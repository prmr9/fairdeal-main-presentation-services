import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deriveNotifications,
  visibleNotifications,
  unreadCount,
  markAllRead,
  formatUnreadCount,
  formatRelativeTime,
  MAX_NOTIFICATIONS,
  type DashboardPayload,
} from "./notifications";

// Fixed reference clock so every derivation is deterministic.
const NOW = Date.parse("2026-09-20T12:00:00.000Z");

const order = (id: string, createdAt: string, total = 10000, status = "placed") => ({
  id,
  total,
  status,
  createdAt,
});

test("zero unread: empty payload and fully-read list both derive to 0", () => {
  assert.equal(unreadCount(deriveNotifications({}, NOW)), 0);
  const items = deriveNotifications(
    { recentOrders: [order("KQ-1", "2026-09-20T10:00:00.000Z")] },
    NOW,
  );
  assert.equal(unreadCount(markAllRead(items)), 0);
});

test("non-zero unread: derived orders start unread", () => {
  const payload: DashboardPayload = {
    recentOrders: [
      order("KQ-1", "2026-09-20T10:00:00.000Z"),
      order("KQ-2", "2026-09-20T11:00:00.000Z"),
    ],
    lowStock: 3,
    openTickets: 0,
  };
  const items = deriveNotifications(payload, NOW);
  // two orders + one low-stock summary, all unread
  assert.equal(items.length, 3);
  assert.equal(unreadCount(items), 3);
});

test("unread indicator caps display at 9+", () => {
  assert.equal(formatUnreadCount(0), "0");
  assert.equal(formatUnreadCount(9), "9");
  assert.equal(formatUnreadCount(10), "9+");
  assert.equal(formatUnreadCount(12), "9+");
});

test("derived list is newest-first", () => {
  const payload: DashboardPayload = {
    recentOrders: [
      order("KQ-old", "2026-09-19T08:00:00.000Z"),
      order("KQ-new", "2026-09-20T09:00:00.000Z"),
      order("KQ-mid", "2026-09-19T20:00:00.000Z"),
    ],
    lowStock: 0,
    openTickets: 0,
  };
  const items = deriveNotifications(payload, NOW);
  assert.deepEqual(
    items.map((n) => n.id),
    ["order-KQ-new", "order-KQ-mid", "order-KQ-old"],
  );
  for (let i = 1; i < items.length; i++) {
    assert.ok(items[i - 1].timestamp >= items[i].timestamp);
  }
});

test("list length is capped at MAX_NOTIFICATIONS", () => {
  const recentOrders = Array.from({ length: MAX_NOTIFICATIONS + 4 }, (_, i) =>
    order(`KQ-${i}`, new Date(NOW - i * 3_600_000).toISOString()),
  );
  const items = deriveNotifications({ recentOrders, lowStock: 0, openTickets: 0 }, NOW);
  // deriveNotifications keeps the full list so unreadCount can reach "9+";
  // the dropdown cap lives in visibleNotifications.
  assert.equal(items.length, MAX_NOTIFICATIONS + 4);
  assert.equal(visibleNotifications(items).length, MAX_NOTIFICATIONS);
});

test("markAllRead flips unread to read and drops the count to 0", () => {
  const items = deriveNotifications(
    {
      recentOrders: [order("KQ-1", "2026-09-20T10:00:00.000Z")],
      lowStock: 2,
      openTickets: 1,
    },
    NOW,
  );
  assert.ok(unreadCount(items) > 0);
  const read = markAllRead(items);
  assert.equal(unreadCount(read), 0);
  assert.ok(read.every((n) => n.read));
  // originals are untouched (new array returned)
  assert.ok(items.every((n) => !n.read));
});

test("formatRelativeTime is deterministic against the supplied now", () => {
  assert.equal(formatRelativeTime(NOW - 2 * 3_600_000, NOW), "2 hours ago");
  assert.equal(formatRelativeTime(NOW - 5 * 60_000, NOW), "5 minutes ago");
});
