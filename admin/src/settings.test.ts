// Tests for the framework-free Business Console Settings registry (KIRA-15).
//
// settings.ts is deliberately pure: it exports the SETTINGS_SECTIONS registry
// that drives the sectioned Settings console plus STORE_SETTINGS_KEYS, the ten
// keys owned by the single PUT /api/admin/settings write. The source's own
// contract promises a "grouping guard": every store-settings key must land in
// exactly one card. These tests ARE that guard — an orphaned key could never be
// saved, and a double-claimed key would be edited by two cards at once.
//
// Runs under the repo harness: `node --import tsx --test src/*.test.ts`.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  SETTINGS_SECTIONS,
  STORE_SETTINGS_KEYS,
  type SettingsSection,
} from "./settings.ts";

const VALID_GROUPS = new Set(["General", "Commerce", "Security", "Governance"]);
const VALID_KINDS = new Set(["card", "nav-action"]);

const ownedFields = (sections: SettingsSection[]): string[] =>
  sections.flatMap((section) => section.fields ?? []);

// Happy path: the registry is a well-formed, addressable list of sections — the
// invariant SettingsPage relies on to render the sub-nav and scroll-spy.
test("every section is uniquely addressable and renderable", () => {
  assert.ok(SETTINGS_SECTIONS.length > 0, "registry must not be empty");

  const ids = SETTINGS_SECTIONS.map((s) => s.id);
  assert.equal(
    new Set(ids).size,
    ids.length,
    "section ids must be unique (they anchor the sub-nav and scroll-spy)",
  );

  for (const section of SETTINGS_SECTIONS) {
    assert.ok(section.id.length > 0, "a section has an empty id");
    assert.ok(
      section.label.length > 0,
      `section ${section.id} needs a label for the sub-nav and card heading`,
    );
    assert.ok(
      section.description.length > 0,
      `section ${section.id} needs a description`,
    );
    assert.ok(
      VALID_GROUPS.has(section.group),
      `section ${section.id} has unknown group ${section.group}`,
    );
    assert.ok(
      VALID_KINDS.has(section.kind),
      `section ${section.id} has unknown kind ${section.kind}`,
    );
  }
});

// The grouping guard the source comment promises: exact 1:1 coverage.
test("every store-settings key is owned by exactly one card", () => {
  const owned = ownedFields(SETTINGS_SECTIONS);

  // No key is claimed twice (would be edited by two cards at once).
  assert.equal(
    new Set(owned).size,
    owned.length,
    "a store-settings key is declared in more than one card's fields",
  );

  // Coverage is exact in both directions: no orphan key (unsavable) and no
  // stray field pointing at a key the PUT write does not own (typo/rename).
  assert.deepEqual(
    [...owned].sort(),
    [...STORE_SETTINGS_KEYS].sort(),
    "card fields must cover STORE_SETTINGS_KEYS exactly, once each",
  );
});

// Edge / error path: only cards own editable fields. A nav-action navigates
// away (e.g. Activity log jumps to the audit page) and has no Editor to render
// a field slice, so it must never claim store-settings keys — and no card may
// reference a key outside the single PUT write.
test("only card sections declare editable fields, all pointing at real keys", () => {
  const knownKeys = STORE_SETTINGS_KEYS as readonly string[];

  for (const section of SETTINGS_SECTIONS) {
    if (section.kind !== "card") {
      assert.ok(
        section.fields === undefined || section.fields.length === 0,
        `${section.kind} section ${section.id} must not own store-settings fields`,
      );
    }
    for (const field of section.fields ?? []) {
      assert.ok(
        knownKeys.includes(field),
        `section ${section.id} references unknown settings key "${field}"`,
      );
    }
  }
});
