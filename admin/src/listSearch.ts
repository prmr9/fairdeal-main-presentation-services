// KIRA-52: list search and list state for the admin console.
//
// Pure, React-free helpers shared by main.tsx's table() and its search box, so
// what staff see in a cell and what the search matches come from ONE place.
// Search matches the displayed cell text plus the record's VALUES (never its
// field names), and listState() decides which of the five list states to show.

export type Row = Record<string, any>;
export type Lookups = { customers: Row[]; categories: Row[] };
export type ListState = "loading" | "failed" | "empty" | "no-matches" | "rows";

// --- Formatting helpers (moved verbatim from main.tsx) ----------------------
export const money = (n: number = 0) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n / 100);
export const label = (s: string) =>
  s
    .replace(/([A-Z])/g, " $1")
    .replace(/[-_]/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
export const date = (s: string) =>
  s
    ? new Date(s).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

// --- Columns (moved verbatim from table() in main.tsx) ----------------------
const COLUMNS: Record<string, string[]> = {
  products: ["name", "categoryId", "price", "stock", "active"],
  categories: ["name", "sort", "active"],
  orders: ["id", "customer", "total", "status", "createdAt"],
  customers: ["name", "phone", "orderCount", "walletBalance", "active"],
  coupons: ["code", "title", "type", "expires", "active"],
  banners: ["title", "subtitle", "sort", "active"],
  wallet: ["customer", "amount", "reason", "createdAt"],
  tickets: ["subject", "customer", "status", "createdAt"],
  "product-requests": ["name", "quantity", "customer", "status"],
  warehouses: ["name", "address", "pincode", "active"],
  pages: ["title", "id"],
  verifications: ["businessName", "customer", "status", "createdAt"],
  referrals: ["customer", "referrerId", "status", "reward"],
  audit: ["action", "entityId", "actorId", "createdAt"],
};
export const columnsFor = (kind: string): string[] => COLUMNS[kind] || ["id"];

export const MONEY_COLUMNS = [
  "price",
  "total",
  "amount",
  "walletBalance",
  "reward",
];

/** Customer display name, falling back to the raw userId as table() shows it. */
export const customerName = (row: Row, customers: Row[]) =>
  customers.find((x) => x.id === row.userId)?.name || row.userId;

/**
 * The text table() displays for one cell. Badges and the name/brand layout are
 * JSX in main.tsx, but their text comes from here so display and search agree.
 */
export function cellText(
  kind: string,
  column: string,
  row: Row,
  lookups: Lookups,
): string {
  const v = row[column];
  if (MONEY_COLUMNS.includes(column)) return money(v);
  if (column === "createdAt") return date(v);
  if (column === "active") return v ? "Active" : "Inactive";
  if (column === "status") return typeof v === "string" ? label(v) : "";
  if (column === "categoryId")
    return String(lookups.categories.find((x) => x.id === v)?.name ?? "");
  if (column === "customer")
    return String(customerName(row, lookups.customers) ?? "");
  const base = String(v ?? "—");
  if (kind === "products" && columnsFor(kind)[0] === column)
    return base + " " + row.brand + " · " + row.unit;
  return base;
}

/** Strings and numbers inside a value, recursively. Keys, booleans and nulls are skipped. */
export function valueTexts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "number") return [String(value)];
  if (Array.isArray(value)) return value.flatMap(valueTexts);
  if (value && typeof value === "object")
    return Object.values(value).flatMap(valueTexts);
  return [];
}

/** The texts table() displays for a row, one entry per column. */
export const rowCells = (kind: string, row: Row, lookups: Lookups): string[] =>
  columnsFor(kind).map((c) => cellText(kind, c, row, lookups));

/** Lower-case, collapse whitespace runs (incl. NBSP from Intl) and trim. */
export const normalise = (s: string) =>
  s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Rows matching the query in a displayed text (from `cells`) or a record value.
 * Each text is tested separately so a query cannot span two cells.
 */
export function filterRows(
  rows: Row[],
  query: string,
  cells: (row: Row) => string[],
): Row[] {
  const q = normalise(query);
  if (!q) return rows;
  return rows.filter((row) =>
    [...cells(row), ...valueTexts(row)].some((t) => {
      const text = normalise(t);
      // 'active' is a substring of 'inactive'; match the badge from its start.
      if (text === "active" || text === "inactive") return text.startsWith(q);
      return text.includes(q);
    }),
  );
}

/** `loaded` = the page has data from a successful load; a refresh keeps it on screen. */
export function listState({
  loading,
  failed,
  loaded,
  total,
  shown,
}: {
  loading: boolean;
  failed: boolean;
  loaded: boolean;
  total: number;
  shown: number;
}): ListState {
  if (!loaded) return failed && !loading ? "failed" : "loading";
  if (total === 0) return "empty";
  if (shown === 0) return "no-matches";
  return "rows";
}

/** Overview and Settings are not lists: they have no rows, count or search. */
export const isListPage = (page: string) =>
  page !== "dashboard" && page !== "settings";

/**
 * Whether a page has data from a successful load. main.tsx keeps `data` null
 * until a load succeeds (changing page clears it), so a failed first load has
 * no data, while a failed refresh keeps its data on screen. An empty list or
 * an Overview payload with zeros still counts as data.
 */
export const hasData = (data: unknown): boolean => data != null;

export function countText(
  shown: number,
  total: number,
  noun: string,
  query: string,
): string {
  return normalise(query) ? `${shown} of ${total} ${noun}` : `${total} ${noun}`;
}
