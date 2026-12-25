// Pure, framework-free wording for the Overview page (KIRA-88).
//
// Imports NO React/DOM. main.tsx calls these helpers and renders the strings;
// every branch is unit-tested in overview.test.ts through the same
// `node --import tsx --test src/*.test.ts` harness as salesChart.ts.

// A count is shown only as a whole, non-negative number. A missing, negative or
// non-finite value (an older server, a bad payload) reads as 0 so the page
// never prints "undefined" or "NaN".
function safeCount(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

// "1 product", "2 products", "0 products". The plural defaults to singular + "s".
export function countLabel(
  n: number,
  singular: string,
  plural: string = singular + "s",
): string {
  const v = safeCount(n);
  return `${v} ${v === 1 ? singular : plural}`;
}

export type StorePulseInput = { lowStock?: unknown; openTickets?: unknown };

export type StorePulse = {
  heading: string;
  stockText: string;
  ticketsText: string;
  stockWaiting: boolean;
  ticketsWaiting: boolean;
};

// What the Store pulse panel says. The heading leads with what needs attention
// first: low stock before waiting customers (the ticket's order), and "All
// caught up" only when neither needs doing. Each button's own flag drives its
// highlight, so a waiting conversation is never hidden behind low stock.
export function storePulse(input: StorePulseInput | null | undefined): StorePulse {
  const lowStock = safeCount(input?.lowStock);
  const openTickets = safeCount(input?.openTickets);

  let heading = "All caught up";
  if (lowStock > 0) {
    heading =
      lowStock === 1
        ? "1 product is running low"
        : `${countLabel(lowStock, "product")} are running low`;
  } else if (openTickets > 0) {
    heading =
      openTickets === 1
        ? "1 customer is waiting for a reply"
        : `${countLabel(openTickets, "customer")} are waiting for a reply`;
  }

  const stockText =
    lowStock === 0
      ? "No products need restocking"
      : lowStock === 1
        ? "1 product needs restocking"
        : `${countLabel(lowStock, "product")} need restocking`;

  const ticketsText =
    openTickets === 0
      ? "No open conversations"
      : countLabel(openTickets, "open conversation");

  return {
    heading,
    stockText,
    ticketsText,
    stockWaiting: lowStock > 0,
    ticketsWaiting: openTickets > 0,
  };
}
