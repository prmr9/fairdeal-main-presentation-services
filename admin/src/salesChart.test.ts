import test from "node:test";
import assert from "node:assert/strict";

// Regression for KIRA-24: the Overview "Order value" panel must gain a
// 7 days / Monthly / Yearly range switch. Its unit-testable client logic lives
// in the new pure module admin/src/salesChart.ts (mirroring the KIRA-2
// notifications.ts and KIRA-15 settings.ts split). On the current, still-buggy
// code that module does not exist and the chart can only ever render the last
// 7 days, so importing it throws and none of the behaviour below can hold.
// After the fix lands the module exists and every assertion — all taken
// verbatim from the approved acceptance criteria — passes.
import {
  seriesForRange,
  formatBucketLabel,
  barHeight,
  emptyRangeMessage,
  type Bucket,
} from "./salesChart.ts";

test("seriesForRange returns the daily series for the default '7d' range", () => {
  const data = {
    dailySales: [
      { day: "2026-09-15", total: 12300 },
      { day: "2026-09-16", total: 0 },
      { day: "2026-09-17", total: 45600 },
    ],
    monthlySales: [{ month: "2026-09", total: 57900 }],
    yearlySales: [{ year: "2026", total: 57900 }],
  };

  // The default range is '7d' and the chart body maps seriesForRange(data, range),
  // so '7d' must select the dailySales entries normalised to {key, total} — the
  // shape main.tsx reads uniformly for every range via v.key/formatBucketLabel(v.key, range).
  assert.deepEqual(seriesForRange(data, "7d"), [
    { key: "2026-09-15", total: 12300 },
    { key: "2026-09-16", total: 0 },
    { key: "2026-09-17", total: 45600 },
  ]);
});

test("seriesForRange returns [] when the payload lacks the series (older server)", () => {
  // Degrade to no bars instead of crashing on .map when the series field is absent.
  assert.deepEqual(seriesForRange({}, "7d"), []);
});

test("formatBucketLabel renders the daily bucket key as '15 Sept', timezone-independent", () => {
  // Built from the bucket key with timeZone:'UTC', so it is stable west of UTC.
  assert.equal(formatBucketLabel("2026-09-15", "7d"), "15 Sept");
});

test("barHeight uses the shared formula and never divides by zero", () => {
  // All-zero series: max is 0 -> must clamp to the 4px minimum, not NaN/Infinity.
  assert.equal(barHeight(0, 0), 4);
  // The tallest bar of a non-zero series is exactly 150px.
  assert.equal(barHeight(150, 150), 150);
  // A bar at half the series max is half height.
  assert.equal(barHeight(75, 150), 75);
});

// KIRA-88: a range with no orders shows a short message instead of empty bars.
const zeros = (n: number): Bucket[] =>
  Array.from({ length: n }, (_, i) => ({ key: String(i), total: 0 }));

test("emptyRangeMessage: 7 zero daily buckets read 'No orders in the last 7 days'", () => {
  assert.equal(emptyRangeMessage(zeros(7), "7d"), "No orders in the last 7 days");
});

test("emptyRangeMessage: 12 zero monthly buckets read 'No orders in the last 12 months'", () => {
  assert.equal(
    emptyRangeMessage(zeros(12), "monthly"),
    "No orders in the last 12 months",
  );
});

test("emptyRangeMessage: 5 zero yearly buckets read 'No orders in the last 5 years'", () => {
  assert.equal(
    emptyRangeMessage(zeros(5), "yearly"),
    "No orders in the last 5 years",
  );
});

test("emptyRangeMessage: a single zero bucket uses the singular unit", () => {
  assert.equal(emptyRangeMessage(zeros(1), "7d"), "No orders in the last 1 day");
});

test("emptyRangeMessage: one non-zero bucket returns null so the bars render", () => {
  const series = zeros(7);
  series[3] = { key: "3", total: 100 };
  assert.equal(emptyRangeMessage(series, "7d"), null);
});

test("emptyRangeMessage: no buckets at all returns null (missing data is not 'No orders')", () => {
  assert.equal(emptyRangeMessage([], "7d"), null);
});

test("emptyRangeMessage reads seriesForRange output for an all-zero week", () => {
  const dailySales = Array.from({ length: 7 }, (_, i) => ({
    day: "2026-09-1" + i,
    total: 0,
  }));
  assert.equal(
    emptyRangeMessage(seriesForRange({ dailySales }, "7d"), "7d"),
    "No orders in the last 7 days",
  );
});
