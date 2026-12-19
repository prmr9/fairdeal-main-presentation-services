import { describe, it } from "node:test";
import assert from "node:assert/strict";

// KIRA-52: list search matches what is on screen, and the list shows
// loading / failed / empty / no-matches / rows as separate states.
import {
  cellText,
  columnsFor,
  countText,
  date,
  filterRows,
  label,
  listState,
  money,
  normalise,
  rowTexts,
  valueTexts,
} from "./listSearch.ts";

const lookups = {
  customers: [
    { id: "u-ravi", name: "Ravi Kumar", phone: "9876500001" },
    { id: "u-meena", name: "Meena Shah", phone: "9876500002" },
  ],
  categories: [
    { id: "c-dairy", name: "Dairy & Eggs" },
    { id: "c-snacks", name: "Snacks" },
  ],
};

const orders = [
  {
    id: "ord-1001",
    userId: "u-ravi",
    total: 120000,
    status: "out-for-delivery",
    createdAt: "2026-12-18T10:00:00.000Z",
    phone: "9811122233",
    address: { line1: "12 MG Road", city: "Gurugram", pincode: "122001" },
    items: [{ productId: "p-1", name: "Amul Butter 500g", quantity: 2 }],
  },
  {
    id: "ord-1002",
    userId: "u-meena",
    total: 45000,
    status: "delivered",
    createdAt: "2026-11-02T10:00:00.000Z",
    phone: "9811100000",
    address: { line1: "4 Sector Road", city: "Gurugram", pincode: "122002" },
    items: [{ productId: "p-2", name: "Tea 1kg", quantity: 1 }],
  },
];
const tickets = [
  {
    id: "t-1",
    userId: "u-ravi",
    subject: "Late delivery",
    status: "open",
    createdAt: "2026-12-10T10:00:00.000Z",
    messages: [{ from: "customer", text: "Driver never arrived" }],
  },
  {
    id: "t-2",
    userId: "u-meena",
    subject: "Refund",
    status: "resolved",
    createdAt: "2026-12-11T10:00:00.000Z",
    messages: [{ from: "customer", text: "Wrong item" }],
  },
];
const productRequests = [
  {
    id: "pr-1",
    userId: "u-ravi",
    name: "Oat milk",
    quantity: 4,
    status: "pending",
  },
  {
    id: "pr-2",
    userId: "u-meena",
    name: "Ragi",
    quantity: 1,
    status: "pending",
  },
];
const verifications = [
  {
    id: "v-1",
    userId: "u-ravi",
    businessName: "Ravi Stores",
    status: "pending",
    createdAt: "2026-12-01T10:00:00.000Z",
  },
  {
    id: "v-2",
    userId: "u-meena",
    businessName: "Shah Mart",
    status: "approved",
    createdAt: "2026-12-02T10:00:00.000Z",
  },
];
const products = [
  {
    id: "p-1",
    name: "Amul Butter 500g",
    brand: "Amul",
    unit: "500 g",
    categoryId: "c-dairy",
    price: 28000,
    stock: 40,
    active: true,
  },
  {
    id: "p-2",
    name: "Masala chips",
    brand: "Lays",
    unit: "50 g",
    categoryId: "c-snacks",
    price: 2000,
    stock: 0,
    active: false,
  },
];

const ids = (rows: Record<string, any>[]) => rows.map((r) => r.id);

describe("moved formatting helpers keep their output", () => {
  it("formats paise as INR", () => {
    assert.equal(normalise(money(120000)), "₹1,200.00");
    assert.equal(normalise(money()), "₹0.00");
  });
  it("labels camelCase and kebab-case", () => {
    assert.equal(label("out-for-delivery"), "Out for delivery");
    assert.equal(label("createdAt"), "Created At");
  });
  it("formats dates and dashes a missing one", () => {
    assert.equal(date("2026-12-18T10:00:00.000Z"), "18 Dec 2026");
    assert.equal(date(""), "—");
  });
  it("keeps the column list, with an id fallback", () => {
    assert.deepEqual(columnsFor("orders"), [
      "id",
      "customer",
      "total",
      "status",
      "createdAt",
    ]);
    assert.deepEqual(columnsFor("unknown"), ["id"]);
  });
});

describe("cellText returns what table() displays", () => {
  it("resolves the customer name, falling back to userId", () => {
    assert.equal(
      cellText("tickets", "customer", tickets[0], lookups),
      "Ravi Kumar",
    );
    assert.equal(
      cellText("tickets", "customer", { userId: "u-ghost" }, lookups),
      "u-ghost",
    );
  });
  it("shows category name, status label, active badge, money and date", () => {
    assert.equal(
      cellText("products", "categoryId", products[0], lookups),
      "Dairy & Eggs",
    );
    assert.equal(
      cellText("orders", "status", orders[0], lookups),
      "Out for delivery",
    );
    assert.equal(
      cellText("products", "active", products[1], lookups),
      "Inactive",
    );
    assert.equal(
      normalise(cellText("orders", "total", orders[0], lookups)),
      "₹1,200.00",
    );
    assert.equal(
      cellText("orders", "createdAt", orders[0], lookups),
      "18 Dec 2026",
    );
  });
  it("adds brand and unit to a product name", () => {
    assert.equal(
      cellText("products", "name", products[0], lookups),
      "Amul Butter 500g Amul · 500 g",
    );
  });
  it("does not throw on missing values", () => {
    assert.doesNotThrow(() =>
      columnsFor("orders").map((c) =>
        cellText("orders", c, { id: "x" }, lookups),
      ),
    );
    assert.equal(cellText("orders", "status", { id: "x" }, lookups), "");
    assert.equal(cellText("orders", "createdAt", { id: "x" }, lookups), "—");
  });
});

describe("valueTexts and rowTexts", () => {
  it("walks nested values and skips keys, booleans and nulls", () => {
    assert.deepEqual(
      valueTexts({
        a: "x",
        b: 2,
        c: true,
        d: null,
        e: [{ f: "y" }],
        g: undefined,
      }),
      ["x", "2", "y"],
    );
  });
  it("never includes a field name", () => {
    assert.equal(
      rowTexts("orders", orders[0], lookups).some((t) => t.includes("userId")),
      false,
    );
  });
});

describe("AC-1: a customer's displayed name finds their rows", () => {
  for (const [kind, rows, expected] of [
    ["orders", orders, "ord-1001"],
    ["tickets", tickets, "t-1"],
    ["product-requests", productRequests, "pr-1"],
    ["verifications", verifications, "v-1"],
  ] as const) {
    it(`finds Ravi Kumar in ${kind}`, () => {
      assert.deepEqual(
        ids(filterRows(kind, [...rows], "Ravi Kumar", lookups)),
        [expected],
      );
    });
  }
});

describe("AC-2: displayed status, badge, category, date and amount match", () => {
  const cases: [string, any[], string, string[]][] = [
    ["orders", orders, "  OUT FOR delivery ", ["ord-1001"]],
    ["products", products, "Active", ["p-1"]],
    ["products", products, "Inactive", ["p-2"]],
    ["products", products, "dairy & eggs", ["p-1"]],
    ["orders", orders, date("2026-12-18T10:00:00.000Z"), ["ord-1001"]],
    ["orders", orders, "18 Dec", ["ord-1001"]],
    ["orders", orders, "₹1,200", ["ord-1001"]],
  ];
  for (const [kind, rows, query, expected] of cases) {
    it(`'${query}' in ${kind} returns ${expected.join(",")}`, () => {
      assert.deepEqual(ids(filterRows(kind, rows, query, lookups)), expected);
    });
  }
  it("returns no inactive row for 'Active'", () => {
    const found = filterRows("products", products, "Active", lookups);
    assert.equal(
      found.some((r) => !r.active),
      false,
    );
  });
  it("returns every row for a blank query", () => {
    assert.deepEqual(ids(filterRows("orders", orders, "   ", lookups)), [
      "ord-1001",
      "ord-1002",
    ]);
  });
});

describe("AC-3: record values still match, field names do not", () => {
  const cases: [string, any[], string, string[]][] = [
    ["orders", orders, "ord-1001", ["ord-1001"]],
    ["orders", orders, "9811122233", ["ord-1001"]],
    ["orders", orders, "12 mg road", ["ord-1001"]],
    ["orders", orders, "amul butter", ["ord-1001"]],
    ["tickets", tickets, "never arrived", ["t-1"]],
  ];
  for (const [kind, rows, query, expected] of cases) {
    it(`'${query}' in ${kind} returns ${expected.join(",")}`, () => {
      assert.deepEqual(ids(filterRows(kind, rows, query, lookups)), expected);
    });
  }
  it("'userId' matches nothing", () => {
    assert.deepEqual(filterRows("orders", orders, "userId", lookups), []);
    assert.deepEqual(filterRows("tickets", tickets, "userId", lookups), []);
  });
  it("does not match across two cells", () => {
    assert.deepEqual(
      filterRows("tickets", tickets, "Ravi Kumar Open", lookups),
      [],
    );
  });
});

describe("AC-4/AC-6: listState picks one of five states", () => {
  const base = {
    loading: false,
    loadFailed: false,
    hasData: true,
    total: 5,
    shown: 5,
  };
  it("is 'loading' while a load runs", () => {
    assert.equal(listState({ ...base, loading: true }), "loading");
  });
  it("is 'failed' when a load failed and there is no data", () => {
    assert.equal(
      listState({
        ...base,
        loadFailed: true,
        hasData: false,
        total: 0,
        shown: 0,
      }),
      "failed",
    );
  });
  it("is 'loading' with no data before the first load settles", () => {
    assert.equal(
      listState({ ...base, hasData: false, total: 0, shown: 0 }),
      "loading",
    );
  });
  it("is 'empty' when the list really is empty", () => {
    assert.equal(listState({ ...base, total: 0, shown: 0 }), "empty");
  });
  it("is 'no-matches' when a search finds nothing", () => {
    assert.equal(listState({ ...base, shown: 0 }), "no-matches");
  });
  it("is 'rows' when a refresh failed but data is still on screen", () => {
    assert.equal(listState({ ...base, loadFailed: true }), "rows");
  });
});

describe("AC-5: countText", () => {
  it("shows 'shown of total' during a search", () => {
    assert.equal(countText(3, 57, "orders", "ravi"), "3 of 57 orders");
  });
  it("shows the total without a search", () => {
    assert.equal(countText(57, 57, "orders", ""), "57 orders");
    assert.equal(countText(57, 57, "orders", "   "), "57 orders");
  });
});
