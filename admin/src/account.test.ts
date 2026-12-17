import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initials,
  displayName,
  roleLabel,
  accountMenuItems,
  DEFAULT_INITIALS,
  DEFAULT_NAME,
  DEFAULT_ROLE,
} from "./account";

// account.ts is the single source of the console's identity derivation, shared
// by the header AccountMenu and the sidebar. These tests pin the pure parts;
// the side-effecting session helpers touch sessionStorage and are exercised in
// the browser, not here.

test("initials: two-word name uses first + last initial", () => {
  assert.equal(initials("Kirana Admin"), "KA");
});

test("initials: single-word name yields one letter", () => {
  assert.equal(initials("Kirana"), "K");
});

test("initials: three-word name uses first and LAST word", () => {
  assert.equal(initials("Kirana Quick Foods"), "KF");
});

test("initials: empty and whitespace-only fall back to the default", () => {
  assert.equal(initials(""), DEFAULT_INITIALS);
  assert.equal(initials("   "), DEFAULT_INITIALS);
});

test("initials: missing name (undefined / null) falls back to the default", () => {
  assert.equal(initials(undefined), DEFAULT_INITIALS);
  assert.equal(initials(null), DEFAULT_INITIALS);
});

test("initials: non-ASCII names keep their (upper-cased) letters", () => {
  assert.equal(initials("Álvaro Núñez"), "ÁN");
  assert.equal(initials("álvaro núñez"), "ÁN");
});

test("initials: mixed casing is upper-cased", () => {
  assert.equal(initials("kirana admin"), "KA");
  assert.equal(initials("kIRANA aDMIN"), "KA");
});

test("initials: collapses irregular internal whitespace", () => {
  assert.equal(initials("  Kirana   Admin  "), "KA");
});

test("displayName / roleLabel fall back when the user is missing", () => {
  assert.equal(displayName(null), DEFAULT_NAME);
  assert.equal(displayName({ name: "" }), DEFAULT_NAME);
  assert.equal(displayName({ name: "Priya Rao" }), "Priya Rao");
  assert.equal(roleLabel(null), DEFAULT_ROLE);
  assert.equal(roleLabel({ role: "admin" }), "Administrator");
  assert.equal(roleLabel({ role: "manager" }), "Manager");
});

test("accountMenuItems returns exactly Settings and Sign out — no Profile", () => {
  const items = accountMenuItems({ name: "Kirana Admin", role: "admin" });
  assert.equal(items.length, 2);
  assert.deepEqual(
    items.map((i) => i.id),
    ["settings", "logout"],
  );
  assert.deepEqual(
    items.map((i) => i.label),
    ["Settings", "Sign out"],
  );
  assert.ok(!items.some((i) => i.id === ("profile" as string)));
});

test("defaults reproduce the strings the sidebar hard-coded before identity was shared", () => {
  // account.ts now backs BOTH the header AccountMenu and the sidebar-foot. For an
  // anonymous or pre-migration session (user === null) the shared derivations
  // must reproduce exactly what the sidebar previously hard-coded, so no such
  // session sees a visual change. This pins that drift-prevention contract.
  assert.equal(DEFAULT_INITIALS, "KA");
  assert.equal(DEFAULT_NAME, "Kirana Admin");
  assert.equal(DEFAULT_ROLE, "Administrator");
  assert.equal(initials(null), "KA");
  assert.equal(displayName(null), "Kirana Admin");
  assert.equal(roleLabel(null), "Administrator");
});
