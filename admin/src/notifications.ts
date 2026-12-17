// Pure, framework-free derivation of the Business Console notification list.
// Deliberately imports no React/DOM module and never calls Date.now() or
// Math.random(): the caller passes `now` in, so every function is deterministic
// and unit-testable. The console derives its notifications client-side from the
// existing /api/admin/dashboard payload — it must NOT call the customer-scoped
// GET /api/v1/notifications route.

export type OrderSummary = {
  id: string;
  total?: number;
  status?: string;
  createdAt?: string;
};

export type DashboardPayload = {
  recentOrders?: OrderSummary[];
  lowStock?: number;
  openTickets?: number;
};

// Mirrors the { id, title, body, read } shape served by the customer
// notifications route, plus a numeric timestamp used for ordering and relative
// time. Read state is ephemeral client state — not persisted across reloads.
export type Notification = {
  id: string;
  title: string;
  body: string;
  timestamp: number;
  read: boolean;
};

// The dropdown lists at most this many items, newest first.
export const MAX_NOTIFICATIONS = 8;

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const rupees = (paise = 0) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

// Derive the notification list from the dashboard payload. One item per recent
// order (using its createdAt as the timestamp) plus at most one synthesized
// summary each for low stock and open support conversations — those are counts,
// not lists, so they are stamped with `now`. Sorted newest-first. The full list
// is returned (NOT capped here) so read state and the unread badge count stay
// accurate; the dropdown caps only the *display* via `visibleNotifications`.
export function deriveNotifications(
  payload: DashboardPayload,
  now: number,
): Notification[] {
  const items: Notification[] = [];
  for (const order of payload.recentOrders ?? []) {
    const parsed = Date.parse(order.createdAt ?? "");
    items.push({
      id: `order-${order.id}`,
      title: `Order ${order.id}`,
      body: `${cap(order.status ?? "placed")} · ${rupees(order.total)}`,
      timestamp: Number.isNaN(parsed) ? now : parsed,
      read: false,
    });
  }
  const lowStock = payload.lowStock ?? 0;
  if (lowStock > 0) {
    items.push({
      id: "low-stock",
      title: "Low stock alert",
      body: `${lowStock} product${lowStock === 1 ? "" : "s"} below the restock threshold`,
      timestamp: now,
      read: false,
    });
  }
  const openTickets = payload.openTickets ?? 0;
  if (openTickets > 0) {
    items.push({
      id: "open-tickets",
      title: "Support conversations",
      body: `${openTickets} open conversation${openTickets === 1 ? "" : "s"} waiting for a reply`,
      timestamp: now,
      read: false,
    });
  }
  return items.sort((a, b) => b.timestamp - a.timestamp);
}

// The dropdown renders at most MAX_NOTIFICATIONS items. Slicing lives here, at
// the display boundary, so the full list from `deriveNotifications` still backs
// `unreadCount` — letting the badge reach "9+" on a busy dashboard.
export function visibleNotifications(items: Notification[]): Notification[] {
  return items.slice(0, MAX_NOTIFICATIONS);
}

// Number of unread notifications.
export function unreadCount(items: Notification[]): number {
  return items.filter((n) => !n.read).length;
}

// Return a new array with every notification marked read (originals untouched).
export function markAllRead(items: Notification[]): Notification[] {
  return items.map((n) => (n.read ? n : { ...n, read: true }));
}

// Display text for the unread indicator, capped at "9+".
export function formatUnreadCount(n: number): string {
  return n > 9 ? "9+" : String(n);
}

// Deterministic relative-time label (e.g. "2 hours ago"), computed against the
// supplied `now` so it never reads the wall clock itself.
export function formatRelativeTime(timestamp: number, now: number): string {
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const diff = timestamp - now;
  const abs = Math.abs(diff);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < minute) return rtf.format(Math.round(diff / 1000), "second");
  if (abs < hour) return rtf.format(Math.round(diff / minute), "minute");
  if (abs < day) return rtf.format(Math.round(diff / hour), "hour");
  return rtf.format(Math.round(diff / day), "day");
}
