import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as symbols from "./symbols";

// symbols.ts is the single barrel the Business Console header pulls every icon
// through. A mistyped or dropped re-export silently becomes an `undefined`
// export here rather than a compile error, so these tests guard that surface.
const HEADER_ICONS = [
  "LayoutDashboard",
  "Bell",
  "Package",
  "Tags",
  "ShoppingBag",
  "Users",
  "Wallet",
  "Ticket",
  "Banners",
  "Settings",
  "LogOut",
  "Search",
  "Plus",
  "X",
  "ArrowUpRight",
  "ChevronRight",
  "Warehouse",
  "ClipboardList",
  "MessageSquare",
  "Layers",
  "FileText",
  "RefreshCw",
] as const;

// lucide-react icons are forwardRef components: functions or objects, never
// primitives or null.
const isRenderable = (value: unknown): boolean =>
  typeof value === "function" || (typeof value === "object" && value !== null);

const bag = symbols as Record<string, unknown>;

describe("symbols barrel", () => {
  it("exports Bell for the new notification bell (KIRA-2 happy path)", () => {
    assert.ok(symbols.Bell !== undefined);
    assert.equal(isRenderable(symbols.Bell), true);
  });

  it("re-exports PanelsTopLeft under the Banners alias only", () => {
    assert.ok(symbols.Banners !== undefined);
    assert.equal(isRenderable(symbols.Banners), true);
    // The alias is the intended public name; the original must not leak through.
    assert.equal(bag.PanelsTopLeft, undefined);
  });

  it("provides every icon the header renders, with no missing exports", () => {
    for (const name of HEADER_ICONS) {
      assert.ok(bag[name] !== undefined, `missing export: ${name}`);
      assert.equal(isRenderable(bag[name]), true, `not renderable: ${name}`);
    }
  });
});
