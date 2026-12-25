import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Style contract for admin/src/style.css (KIRA-27).
 *
 * style.css is the console's only stylesheet, and before this story it carried
 * ~100 distinct hex literals and no custom properties at all: the same visual
 * idea was written five different ways. The token block at the top of the sheet
 * is now the single source of truth, and THIS FILE is what keeps it that way.
 *
 * The rule it enforces: below the :root block, a raw hex literal is a bug
 * unless it is on ALLOWED_HEX below with a one-line reason. Adding a colour to
 * a rule without either mapping it to a token or justifying it here fails
 * `npm test -w admin`, so the vocabulary cannot quietly drift back apart.
 *
 * The stylesheet is read from disk as text. There is no DOM and no CSS parser
 * involved, so this runs in plain `node --test` alongside the other unit tests.
 */

const STYLESHEET = fileURLToPath(new URL("./style.css", import.meta.url));
const css = readFileSync(STYLESHEET, "utf8");

/* -------------------------------------------------------------------------
   Allowlist: every hex that is still allowed to appear below :root.

   These are the values the ticket did NOT authorise collapsing — one-off
   accents, the semantic error/notice blocks, the login split-screen, the
   translucent shadow/scrim layers, and the body-text greys that sit between
   --ink-2 and --muted. Each needs a reason; a value with no reason does not
   belong in the stylesheet.
   ------------------------------------------------------------------------- */
export const ALLOWED_HEX: Record<string, string> = {
  // --- one-off brand-family accents (deliberately not folded into --brand) ---
  "#2a5da1":
    "Selected sidebar nav fill; reads on the dark --sb-bg, not on white like --brand.",
  "#487cc1":
    "Sales chart bar fill; a lighter brand shade tuned for large solid areas.",
  "#5283bd":
    "Stat-tile icon; a lighter brand shade that keeps the icon quieter than the value.",
  "#38a269":
    "The green accent in the KIRA logo wordmark; a brand mark, not a status.",
  "#50b482":
    "The 'store online' status dot; brighter than --green-fg so it reads at 6px.",

  // --- notification bell + account menu interactive states (KIRA-2 / KIRA-3) -
  "#e7ecf4":
    "Notification bell hover fill; a cool grey wash that is not a page surface.",
  "#dce7f6":
    "Notification bell open/active fill; a brand wash deeper than --brand-tint.",
  "#b9cdea":
    "Bell inset ring and avatar open-state outer ring; the mid-tone between the two.",
  "#d5474f":
    "Unread-count pip fill; a saturated red that must out-shout --red-fg on white.",
  "#5b6a7f":
    "Resting bell icon; deliberately darker than --muted so the bell reads as a control.",
  "#657287":
    "Resting .icon-button glyph; pairs with the --surface-2 chip behind it.",

  // --- semantic blocks that are NOT badges (no token pair exists for them) ---
  "#fff1f1":
    "Danger button fill; a destructive control, lighter than the --red-bg badge.",
  "#bd3e43":
    "Danger button text; darker than --red-fg because it labels an action.",
  "#fff0f0":
    "Inline .error block fill; a full-width alert, not a --red-bg status chip.",
  "#a93039":
    "Inline .error block text; the darkest red in the console, for alert copy.",
  "#ffd6da":
    "Inline .error block border; a red border, not a neutral --border.",
  "#eaf7ef":
    "Inline .notice block fill; a full-width success banner, not a green badge.",
  "#2c7649":
    "Inline .notice block text; darker than --green-fg for banner-length copy.",
  "#eef7f2":
    "Environment .demo-pill fill; a capsule in the header, not a table badge.",
  "#4c7b63":
    "Environment .demo-pill text; muted green that stays quiet in the header.",
  "#eef5ff":
    "Support-reply chat bubble; tinted blue to separate it from the customer bubble.",

  // --- body text between --ink-2 and --muted -------------------------------
  // The ticket authorises collapsing the MUTED greys only. These are body-copy
  // weights; folding them into a token would change type colour on real copy.
  "#203046":
    "Text typed into an input; darker than --ink-2 for editable content.",
  "#263b56":
    "Emphasised table cell text (`td strong`); one step up from cell body copy.",
  "#546377":
    "Table cell body text; sits between --ink-2 and --muted by design.",
  "#45617f":
    "Store-pulse checklist button label; a link-ish weight on a tinted row.",
  "#61738c":
    "Drawer paragraph copy; lighter than table copy in the narrower column.",
  "#64788f":
    "Empty-state heading; quieter than --ink-2 so the empty state stays calm.",
  "#2b3a4f":
    "Popover body text in the notification and account panels (floating surface).",
  "#22344c": "Popover title text in the notification and account panels.",
  "#5c6b7e":
    "Notification item body copy; quieter than the item title above it.",
  "#3d4c60":
    "Account-menu item label; a menu row, lighter than --ink, darker than --muted.",
  "#a0adbd": "Page footer; a lighter de-emphasis than --muted, by design.",

  // --- neutral state indicators --------------------------------------------
  "#c3ccd8": "Settings save-bar dot in its idle (nothing to save) state.",
  "#b6c0cd": "Settings checklist icon before the check passes.",

  // --- login split-screen: its own dark story panel, like the sidebar -------
  "#112d4f": "Login story panel background; a standalone marketing surface.",
  "#a8bbd1": "Login story paragraph copy on that dark panel.",
  "#7190b2": "Login story caption on that dark panel.",
  "#5f7c9a": "Login demo-note label.",
  "#8e9daf": "Login demo-note value.",

  // --- translucent layers (8-digit hex; alpha is part of the value) ---------
  "#16304d24":
    "Notification / account popover drop shadow; alpha is part of the value.",
  "#16305217": "Settings save-bar drop shadow; alpha is part of the value.",
  "#18304b20": "Drawer drop shadow; alpha is part of the value.",
  "#0f223b66": "Modal overlay scrim; alpha is part of the value.",
};

/* -------------------------------------------------------------------------
   Scanner. Pure over CSS text so the failure case can be demonstrated on a
   synthetic stylesheet, not only on the committed one.
   ------------------------------------------------------------------------- */

/**
 * A hex literal is a `#` followed by 3-8 hex digits. This deliberately cannot
 * tell a `#RRGGBB` value apart from an ID selector whose name is entirely hex
 * digits (`#fade`, `#beef`, `#cafe`): both are `#` + hex, and without a real CSS
 * parser there is no whitespace-safe way to distinguish a selector position
 * (`.foo #fade { ... }`) from a value position (`border: 1px solid #abc`). That
 * is a knowing trade-off. The console styles by class, so no such selector
 * exists today; and a heuristic that excluded selectors would risk the far worse
 * failure for a drift guard -- silently NOT flagging a genuine raw-hex value. If
 * a future story adds a hex-named ID selector below :root, allowlist it above
 * with that reason rather than loosening this pattern.
 */
const HEX = /#[0-9a-fA-F]{3,8}(?![0-9a-fA-F])/g;

/** Blank out a slice, keeping newlines so reported line numbers stay true. */
function mask(source: string, start: number, end: number): string {
  const blanked = source.slice(start, end).replace(/[^\n]/g, " ");
  return source.slice(0, start) + blanked + source.slice(end);
}

/** Index range of the single `:root { ... }` declaration block. */
export function rootBlockRange(source: string): { start: number; end: number } {
  const start = source.indexOf(":root {");
  assert.notEqual(start, -1, "style.css must declare a :root token block");
  const end = source.indexOf("\n}\n", start);
  assert.notEqual(end, -1, ":root block is not closed");
  return { start, end: end + 3 };
}

export type HexViolation = { hex: string; line: number; text: string };

/**
 * Every hex literal below the :root block that is not allowlisted.
 *
 * Comments are masked out: comments are where a token's reasoning lives, and a
 * prose mention of a colour is documentation, not a declaration.
 */
export function rawHexOutsideRoot(
  source: string,
  allowed: Record<string, string> = ALLOWED_HEX,
): HexViolation[] {
  const { start, end } = rootBlockRange(source);
  let scanned = mask(source, start, end);
  for (const comment of source.matchAll(/\/\*[\s\S]*?\*\//g)) {
    const at = comment.index;
    scanned = mask(scanned, at, at + comment[0].length);
  }
  const violations: HexViolation[] = [];
  scanned.split("\n").forEach((text, index) => {
    for (const found of text.matchAll(HEX)) {
      const hex = found[0].toLowerCase();
      if (!(hex in allowed)) {
        violations.push({ hex, line: index + 1, text: text.trim() });
      }
    }
  });
  return violations;
}

/** Custom property names declared inside the :root block. */
export function declaredTokens(source: string): string[] {
  const { start, end } = rootBlockRange(source);
  return [...source.slice(start, end).matchAll(/^\s*(--[\w-]+):/gm)].map(
    (m) => m[1],
  );
}

/* -------------------------------------------------------------------------
   Tests
   ------------------------------------------------------------------------- */

describe("style.css token block", () => {
  it("declares exactly one :root block, at the top of the sheet", () => {
    assert.equal(css.match(/^:root \{/gm)?.length, 1);
    const before = css.slice(0, css.indexOf(":root {"));
    // Only the header comment may precede it — no rule may.
    assert.equal(before.replace(/\/\*[\s\S]*?\*\//g, "").trim(), "");
  });

  it("declares every token the rest of this epic is built on", () => {
    const tokens = new Set(declaredTokens(css));
    const required = [
      // brand + text
      "--brand",
      "--brand-strong",
      "--brand-tint",
      "--ink",
      "--ink-2",
      "--muted",
      // borders + surfaces
      "--border",
      "--border-soft",
      "--bg",
      "--surface",
      "--surface-2",
      // the four existing status pairs plus the new amber one
      "--green-bg",
      "--green-fg",
      "--blue-bg",
      "--blue-fg",
      "--red-bg",
      "--red-fg",
      "--gray-bg",
      "--gray-fg",
      "--amber-bg",
      "--amber-fg",
      // sidebar palette, under its own prefix
      "--sb-bg",
      "--sb-surface",
      "--sb-hover",
      "--sb-border",
      "--sb-avatar",
      "--sb-ink",
      "--sb-nav",
      // radii, spacing, type
      "--radius-sm",
      "--radius-md",
      "--radius-pill",
      "--space-1",
      "--space-2",
      "--space-3",
      "--space-4",
      "--text-3xs",
      "--text-2xs",
      "--text-xs",
      "--text-sm",
      "--text-base",
      "--text-md",
      "--text-lg",
      "--text-xl",
      "--text-2xl",
      "--text-3xl",
      // focus + motion
      "--focus-border",
      "--focus-ring",
      "--motion-duration",
      "--motion-ease",
    ];
    const missing = required.filter((name) => !tokens.has(name));
    assert.deepEqual(missing, [], `missing tokens: ${missing.join(", ")}`);
  });

  it("holds the radius scale the collapses were made against", () => {
    const { start, end } = rootBlockRange(css);
    const root = css.slice(start, end);
    assert.match(root, /--radius-sm:\s*8px;/);
    assert.match(root, /--radius-md:\s*11px;/);
  });

  it("uses no token it has not declared", () => {
    const declared = new Set(declaredTokens(css));
    // --product-tint is set inline per product row in main.tsx, never in CSS.
    declared.add("--product-tint");
    const used = new Set(
      [...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]),
    );
    const undeclared = [...used].filter((name) => !declared.has(name));
    assert.deepEqual(
      undeclared,
      [],
      `undeclared tokens used: ${undeclared.join(", ")}`,
    );
  });
});

describe("style.css raw-hex guard", () => {
  it("has no raw hex below :root that is not allowlisted", () => {
    const violations = rawHexOutsideRoot(css);
    assert.deepEqual(
      violations,
      [],
      violations
        .map((v) => `line ${v.line}: ${v.hex} in \`${v.text}\``)
        .join("\n"),
    );
  });

  it("gives every allowlisted hex a non-empty reason", () => {
    for (const [hex, reason] of Object.entries(ALLOWED_HEX)) {
      assert.match(hex, /^#[0-9a-f]{3,8}$/, `${hex} must be lower-case hex`);
      assert.ok(
        reason.trim().length > 20,
        `${hex} needs a real reason, got "${reason}"`,
      );
    }
  });

  it("keeps no dead allowlist entries", () => {
    // An allowlisted value that no longer appears has been tokenised; drop it,
    // so the list cannot grow into a blanket permission slip.
    const present = new Set(
      [...css.matchAll(HEX)].map((m) => m[0].toLowerCase()),
    );
    const dead = Object.keys(ALLOWED_HEX).filter((hex) => !present.has(hex));
    assert.deepEqual(dead, [], `allowlisted but unused: ${dead.join(", ")}`);
  });

  it("FAILS when a raw hex is added outside :root without an allowlist entry", () => {
    const tampered = `${css}\n.kira27-probe {\n  color: #abc123;\n}\n`;
    const violations = rawHexOutsideRoot(tampered);
    assert.equal(violations.length, 1);
    assert.equal(violations[0].hex, "#abc123");
    assert.match(violations[0].text, /color: #abc123;/);
    // ...and passes again once that value is justified.
    assert.deepEqual(
      rawHexOutsideRoot(tampered, {
        ...ALLOWED_HEX,
        "#abc123": "Probe value used by this test only.",
      }),
      [],
    );
  });

  it("does not flag hex inside the :root block or inside comments", () => {
    assert.deepEqual(rawHexOutsideRoot(`${css}\n/* see #abc123 */\n`), []);
    const extraToken = css.replace(":root {", ":root {\n  --probe: #abc123;");
    assert.deepEqual(rawHexOutsideRoot(extraToken), []);
  });
});

describe("style.css shared foundations", () => {
  it("gives every focusable element a global :focus-visible ring", () => {
    assert.match(
      css,
      /^:focus-visible \{\n\s*outline: 2px solid var\(--focus-border\);\n\s*outline-offset: 2px;\n\}/m,
    );
  });

  it("keeps the focus-visible rules that already existed", () => {
    // KIRA-27 may only ADD focus styling. These four pre-date it.
    for (const selector of [
      ".icon-button.notif-bell:focus-visible",
      ".range-btn:focus-visible",
      ".settings-subnav-link:focus-visible",
      ".account-menu__trigger:focus-visible",
      ".account-menu__item:focus-visible",
    ]) {
      assert.ok(css.includes(`${selector} {`), `${selector} must survive`);
    }
  });

  it("routes both existing transitions through the motion tokens", () => {
    assert.equal(
      css.includes("0.15s ease"),
      false,
      "no hard-coded transition timing",
    );
    assert.ok(css.includes("var(--motion-duration) var(--motion-ease)"));
  });

  it("defines .skeleton and .badge.amber, documented and unused by any page", () => {
    assert.ok(css.includes(".skeleton {"));
    assert.ok(css.includes("@keyframes skeleton-shimmer"));
    assert.ok(css.includes(".badge.amber {"));
    // Each is introduced by a comment block naming the stories that consume it.
    assert.match(css, /Skeleton placeholder \(KIRA-27\)[\s\S]*?\.skeleton \{/);
    assert.match(
      css,
      /Amber \/ warning status \(KIRA-27\)[\s\S]*?\.badge\.amber \{/,
    );
  });

  it("closes the sheet with the reduced-motion block so nothing re-enables motion", () => {
    const block = css.indexOf("@media (prefers-reduced-motion: reduce)");
    assert.notEqual(block, -1, "a prefers-reduced-motion block must exist");
    // Nothing but that block may follow it.
    const tail = css.slice(block);
    assert.equal(tail.trimEnd().endsWith("}"), true);
    assert.equal(
      css.indexOf("@media (prefers-reduced-motion: reduce)", block + 1),
      -1,
      "there must be exactly one reduced-motion block",
    );
    // It collapses transitions AND the skeleton shimmer.
    assert.match(tail, /transition-duration: 0\.01ms !important;/);
    assert.match(tail, /\.skeleton \{\n\s*animation: none !important;/);
    // And it really is last: no selector opens after it closes.
    const afterBlock = tail.slice(tail.lastIndexOf("\n}") + 2).trim();
    assert.equal(afterBlock, "");
  });
});

const markup = readFileSync(
  fileURLToPath(new URL("./main.tsx", import.meta.url)),
  "utf8",
);
const accountMenu = readFileSync(
  fileURLToPath(new URL("./AccountMenu.tsx", import.meta.url)),
  "utf8",
);

/** assert.match dumps the whole 63 kB file on failure; this just names it. */
function hasMarkup(source: string, pattern: RegExp, what: string): void {
  assert.ok(pattern.test(source), `expected markup: ${what}`);
}

describe("style.css keyboard reachability", () => {
  /**
   * The global `:focus-visible` rule applies to anything focusable, so the
   * controls the ticket calls out only get a ring if they really are native
   * buttons. They are — assert it here so a later refactor to a <div> that
   * silently drops the ring shows up as a test failure rather than as an
   * accessibility regression nobody notices.
   */
  it("renders the controls the ticket names as native buttons", () => {
    // Sidebar nav, Store pulse rows and the table View/Edit links.
    hasMarkup(markup, /<nav>[\s\S]*?<button/, "sidebar nav renders <button>");
    hasMarkup(
      markup,
      /Store pulse[\s\S]{0,400}?<button\s+onClick=/,
      "Store pulse rows are <button>",
    );
    hasMarkup(
      markup,
      /<button\s+className="text-button"/,
      "table View/Edit are <button>",
    );
    hasMarkup(
      markup,
      /<RefreshCw size=\{16\} \/> Refresh/,
      "Refresh is a <button> label",
    );
  });

  it("keeps the two full-viewport dismiss layers out of the ring", () => {
    // The account catcher is tabIndex={-1}; both opt out explicitly in CSS so a
    // ring is never painted around the whole viewport.
    hasMarkup(
      accountMenu,
      /className="account-menu__catcher"[\s\S]*?tabIndex=\{-1\}/,
      "account catcher is tabIndex={-1}",
    );
    assert.ok(css.includes(".overlay.notif-overlay:focus-visible,"));
    assert.ok(css.includes(".account-menu__catcher:focus-visible {"));
  });

  it("renders each .stat tile as a native button that gets the global ring", () => {
    // KIRA-27 left .stat a presentational <div>; KIRA-88 makes each tile a
    // <button> that opens its matching page. The global :focus-visible rule
    // needs no per-component opt-in, so the tile gets the ring without a
    // .stat:focus-visible override (which would be a second, drifting ring).
    hasMarkup(
      markup,
      /<button\s+type="button"\s+className="stat"\s+key=\{title\}\s+onClick=\{\(\) => change\(target\)\}/,
      ".stat is a <button> that calls change(target)",
    );
    assert.equal(/<div className="stat"/.test(markup), false);
    assert.equal(css.includes(".stat:focus-visible"), false);
  });

  it("maps each Overview card to its page (KIRA-88)", () => {
    for (const [title, target] of [
      ["Order value", "orders"],
      ["Total orders", "orders"],
      ["Customers", "customers"],
      ["Low stock", "products"],
    ]) {
      hasMarkup(
        markup,
        new RegExp(`"${title}",[^\\]]*?"${target}",\\s*\\]`),
        `${title} card opens ${target}`,
      );
    }
  });

  it("highlights each Store pulse row only from its own flag (KIRA-88)", () => {
    hasMarkup(
      markup,
      /change\("products"\)\}\s+className=\{pulse\.stockWaiting \? "attention" : undefined\}/,
      "inventory row uses stockWaiting",
    );
    hasMarkup(
      markup,
      /change\("tickets"\)\}\s+className=\{pulse\.ticketsWaiting \? "attention" : undefined\}/,
      "conversations row uses ticketsWaiting",
    );
    assert.ok(css.includes(".checklist > button.attention {"));
  });

  it("shows the empty-range message in a <p className=\"empty\"> instead of the bars (KIRA-88)", () => {
    hasMarkup(
      markup,
      /const emptyText = emptyRangeMessage\(series, range\);\s+return emptyText \? \(\s+<p className="empty sales-empty">\{emptyText\}<\/p>\s+\) : \(\s+<div className="bars">/,
      "emptyRangeMessage swaps the bars for <p class=\"empty\">",
    );
  });
});

describe("style.css leaves existing behaviour intact", () => {
  /**
   * KIRA-27 is a stylesheet-only story: main.tsx, AccountMenu.tsx and
   * settings.tsx are untouched. These assertions pin the structural rules the
   * four interactive surfaces named in the ticket depend on, so a token swap
   * cannot quietly break their layout or stacking.
   */
  const load = (selector: string): string => {
    const at = css.indexOf(`${selector} {`);
    assert.notEqual(at, -1, `${selector} must exist`);
    return css.slice(at, css.indexOf("\n}", at));
  };

  it("keeps the notification bell and its panel stacked as before", () => {
    assert.match(load(".icon-button.notif-bell"), /position: relative;/);
    assert.match(load(".panel.notif-panel"), /z-index: 30;/);
    assert.match(load(".overlay.notif-overlay"), /z-index: 20;/);
    assert.match(load(".badge.notif-badge"), /border-radius: 999px;/);
  });

  it("keeps the account menu stacked above its catcher", () => {
    assert.match(load(".panel.account-menu__panel"), /z-index: 40;/);
    assert.match(load(".account-menu__catcher"), /z-index: 30;/);
    assert.match(
      load('.account-menu__trigger[aria-expanded="true"]'),
      /z-index: 41;/,
    );
  });

  it("keeps the settings console three-column with its sticky rails", () => {
    assert.match(
      load(".settings-console"),
      /grid-template-columns: 200px minmax\(0, 1fr\) 300px;/,
    );
    assert.match(load(".settings-subnav"), /position: sticky;/);
    assert.match(load(".settings-savebar"), /position: sticky;/);
    // Both responsive breakpoints survive untouched.
    assert.ok(css.includes("@media (max-width: 1100px)"));
    assert.ok(css.includes("@media (max-width: 750px)"));
  });

  it("keeps the order-value range switch a filled segmented control", () => {
    assert.match(load(".range-switch"), /display: inline-flex;/);
    assert.match(load(".range-btn.selected"), /background: var\(--brand\);/);
    assert.match(load(".range-btn.selected"), /color: white;/);
  });
});
