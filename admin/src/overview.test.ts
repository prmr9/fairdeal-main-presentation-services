import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { countLabel, storePulse } from "./overview.ts";

// KIRA-88: Overview Store pulse leads with what needs attention, and counts
// read properly ("1 product", "2 products").

describe("countLabel", () => {
  it("uses the plural for zero", () => {
    assert.equal(countLabel(0, "product"), "0 products");
  });
  it("uses the singular for one", () => {
    assert.equal(countLabel(1, "product"), "1 product");
  });
  it("uses the plural for two or more", () => {
    assert.equal(countLabel(2, "product"), "2 products");
    assert.equal(countLabel(12, "month"), "12 months");
  });
  it("accepts an explicit irregular plural", () => {
    assert.equal(countLabel(2, "child", "children"), "2 children");
    assert.equal(countLabel(1, "child", "children"), "1 child");
  });
  it("reads a non-finite or negative count as 0", () => {
    assert.equal(countLabel(Number.NaN, "product"), "0 products");
    assert.equal(countLabel(-3, "product"), "0 products");
  });
});

describe("storePulse heading", () => {
  it("leads with low stock when only stock is low", () => {
    const p = storePulse({ lowStock: 3, openTickets: 0 });
    assert.equal(p.heading, "3 products are running low");
    assert.equal(p.stockWaiting, true);
    assert.equal(p.ticketsWaiting, false);
  });

  it("leads with waiting customers when only conversations are open", () => {
    const p = storePulse({ lowStock: 0, openTickets: 2 });
    assert.equal(p.heading, "2 customers are waiting for a reply");
    assert.equal(p.stockWaiting, false);
    assert.equal(p.ticketsWaiting, true);
  });

  it("leads with stock when both need attention, but flags both buttons", () => {
    const p = storePulse({ lowStock: 3, openTickets: 2 });
    assert.equal(p.heading, "3 products are running low");
    assert.equal(p.stockWaiting, true);
    assert.equal(p.ticketsWaiting, true);
  });

  it("says All caught up when nothing needs doing", () => {
    const p = storePulse({ lowStock: 0, openTickets: 0 });
    assert.equal(p.heading, "All caught up");
    assert.equal(p.stockWaiting, false);
    assert.equal(p.ticketsWaiting, false);
  });

  it("uses singular wording for one product", () => {
    assert.equal(
      storePulse({ lowStock: 1, openTickets: 0 }).heading,
      "1 product is running low",
    );
  });

  it("uses singular wording for one customer", () => {
    assert.equal(
      storePulse({ lowStock: 0, openTickets: 1 }).heading,
      "1 customer is waiting for a reply",
    );
  });
});

describe("storePulse button text", () => {
  it("reads 'No …' at zero", () => {
    const p = storePulse({ lowStock: 0, openTickets: 0 });
    assert.equal(p.stockText, "No products need restocking");
    assert.equal(p.ticketsText, "No open conversations");
  });

  it("reads singular at one", () => {
    const p = storePulse({ lowStock: 1, openTickets: 1 });
    assert.equal(p.stockText, "1 product needs restocking");
    assert.equal(p.ticketsText, "1 open conversation");
  });

  it("reads plural above one", () => {
    const p = storePulse({ lowStock: 4, openTickets: 5 });
    assert.equal(p.stockText, "4 products need restocking");
    assert.equal(p.ticketsText, "5 open conversations");
  });
});

describe("storePulse with missing or bad data", () => {
  it("treats missing fields as zero instead of printing undefined", () => {
    const p = storePulse({});
    assert.equal(p.heading, "All caught up");
    assert.equal(p.stockText, "No products need restocking");
    assert.equal(p.ticketsText, "No open conversations");
    assert.equal(p.stockWaiting, false);
    assert.equal(p.ticketsWaiting, false);
  });

  it("treats a null payload as zero", () => {
    assert.equal(storePulse(null).heading, "All caught up");
    assert.equal(storePulse(undefined).heading, "All caught up");
  });

  it("treats non-finite counts as zero instead of printing NaN", () => {
    const p = storePulse({ lowStock: Number.NaN, openTickets: "abc" });
    assert.equal(p.heading, "All caught up");
    assert.doesNotMatch(
      JSON.stringify(p),
      /NaN|undefined/,
      "no NaN/undefined leaks into any string",
    );
  });

  it("accepts numeric strings from the API", () => {
    const p = storePulse({ lowStock: "2", openTickets: "0" });
    assert.equal(p.heading, "2 products are running low");
  });
});
