// Pure, framework-free logic for the Overview "Order value" chart (KIRA-24).
//
// Deliberately imports NO React/DOM and NO chart/component library: it is one
// chart with three client-side views (7 days / Monthly / Yearly) driven by a
// single dashboard payload. Every function here is deterministic and unit-tested
// through the same `node --import tsx --test src/*.test.ts` harness as
// notifications.ts / settings.ts. main.tsx keeps only JSX + the `range` state.

import { countLabel } from "./overview.ts";

export type RangeKey = "7d" | "monthly" | "yearly";

// Single source of truth for the segmented control's order and labels, and which
// response field each range reads. main.tsx maps this to render the buttons.
export type Range = {
  key: RangeKey;
  label: string;
  field: "dailySales" | "monthlySales" | "yearlySales";
};

export const RANGES: Range[] = [
  { key: "7d", label: "7 days", field: "dailySales" },
  { key: "monthly", label: "Monthly", field: "monthlySales" },
  { key: "yearly", label: "Yearly", field: "yearlySales" },
];

// A normalised chart column: `key` is the bucket identifier (a YYYY-MM-DD day,
// YYYY-MM month, or YYYY year) and `total` is integer paise.
export type Bucket = { key: string; total: number };

// Selects the series for a range from the dashboard payload and normalises each
// server entry ({day|month|year, total}) to {key, total}. Returns [] when the
// field is absent (an older server that only ships dailySales degrades to "no
// bars for this range" instead of crashing on .map of undefined).
export function seriesForRange(data: any, rangeKey: string): Bucket[] {
  const range = RANGES.find((r) => r.key === rangeKey);
  if (!range) return [];
  const raw = data?.[range.field];
  if (!Array.isArray(raw)) return [];
  return raw.map((entry: any) => ({
    key: String(entry?.day ?? entry?.month ?? entry?.year ?? ""),
    total: Number(entry?.total) || 0,
  }));
}

// Formats a bucket key for the axis label. All dates are read in UTC so the
// label matches the UTC buckets the server built (no local-timezone day shift):
//   "7d"      "2026-09-15" -> "15 Sept"
//   "monthly" "2026-09"    -> "Sept 2026"
//   "yearly"  "2026"       -> "2026"
export function formatBucketLabel(key: string, rangeKey: string): string {
  if (rangeKey === "yearly") return key;
  const date = new Date(key);
  if (rangeKey === "monthly")
    return date.toLocaleDateString("en-IN", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

// Bar pixel height, kept byte-identical to the original 7-day chart: floor of
// 4px so an empty column is still visible, and Math.max(max, 1) guards the
// divide when the whole window is zero (plausible now that Monthly/Yearly can
// select an all-quiet period).
export function barHeight(total: number, max: number): number {
  return Math.max(4, (150 * total) / Math.max(max, 1));
}

// Tallest total in a series, used as the scaling denominator for barHeight.
export function maxTotal(series: Bucket[]): number {
  return series.reduce((m, b) => Math.max(m, b.total), 0);
}

// The unit one bucket covers for each range. Typed on RangeKey so adding a range
// without a unit fails typecheck instead of printing "last 7 undefineds".
const BUCKET_UNIT: Record<RangeKey, string> = {
  "7d": "day",
  monthly: "month",
  yearly: "year",
};

// KIRA-88: the message the chart shows instead of bars when the selected range
// had no orders, e.g. "No orders in the last 7 days". The length comes from the
// number of buckets the server sent, so the 12-month and 5-year windows are not
// hardcoded. Returns null when there is something to draw (any bucket above 0)
// and also when the series is empty: missing data is not reported as "No
// orders", so an older server keeps today's behaviour.
export function emptyRangeMessage(
  series: Bucket[],
  rangeKey: RangeKey,
): string | null {
  if (series.length === 0 || maxTotal(series) > 0) return null;
  const unit = BUCKET_UNIT[rangeKey];
  if (!unit) return null;
  return "No orders in the last " + countLabel(series.length, unit);
}
