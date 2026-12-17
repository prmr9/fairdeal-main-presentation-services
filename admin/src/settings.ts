// Pure, framework-free logic + registry for the Business Console Settings page.
//
// Deliberately imports NO React/DOM module and never reads the wall clock: every
// function is deterministic (callers pass `now` in) and unit-testable through the
// same `node --import tsx --test src/*.test.ts` harness as notifications.ts.
//
// This module is the single source of truth for the sectioned Settings console:
// the SETTINGS_SECTIONS registry drives both the left sub-nav and the right
// column of cards, and every derived figure the page shows (production health,
// dirty save-bar state, invite status, counts) is computed here. All helpers are
// null/empty-safe so SettingsPage can render during the initial load or a
// mid-save reload without NaN or null-access throws.

export type SettingsGroup = "General" | "Commerce" | "Security" | "Governance";

// A section is either a `card` rendered in the main column (and observed by the
// scroll-spy) or a `nav-action` that navigates elsewhere (Activity log jumps to
// the audit page instead of scrolling in place).
export type SettingsSection = {
  id: string;
  group: SettingsGroup;
  // Display name for the sub-nav link and the card heading. Named `label` so a
  // section is nav-addressable/renderable without reaching into presentation.
  label: string;
  description: string;
  kind: "card" | "nav-action";
  // Store-settings keys owned by this card, if any. Used to feed each Editor a
  // filtered slice of the shared fields.settings spec.
  fields?: string[];
};

// The ten store-settings keys owned by the single PUT /api/admin/settings write.
// Kept here so the grouping guard can assert every key lands in exactly one card.
export const STORE_SETTINGS_KEYS = [
  "companyName",
  "tagline",
  "supportEmail",
  "supportPhone",
  "deliveryFee",
  "freeDeliveryAbove",
  "minOrder",
  "serviceablePincodes",
  "primaryColor",
  "accentColor",
] as const;

// The registry. Reading order of the card sections is the tab / screen-reader
// order of the main column, so it is authored top-to-bottom exactly as rendered.
export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    id: "store-profile",
    group: "General",
    label: "Store profile",
    description:
      "Company name, tagline and the support contacts customers see in the app.",
    kind: "card",
    fields: ["companyName", "tagline", "supportEmail", "supportPhone"],
  },
  {
    id: "branding",
    group: "General",
    label: "Branding",
    description:
      "The primary and accent colours applied across the customer app.",
    kind: "card",
    fields: ["primaryColor", "accentColor"],
  },
  {
    id: "ordering-delivery",
    group: "Commerce",
    label: "Ordering & delivery",
    description:
      "Delivery fees, order minimums, serviceable pincodes and the controls that open or pause customer ordering.",
    kind: "card",
    fields: [
      "deliveryFee",
      "freeDeliveryAbove",
      "minOrder",
      "serviceablePincodes",
    ],
  },
  {
    id: "customer-access",
    group: "Commerce",
    label: "Customer access",
    description:
      "Issue and revoke private invite and recovery codes for pilot customers.",
    kind: "card",
  },
  {
    id: "authentication",
    group: "Security",
    label: "Authentication",
    description: "Change your own password. Signs out every active session.",
    kind: "card",
  },
  {
    id: "staff-roles",
    group: "Security",
    label: "Staff & roles",
    description:
      "Named staff accounts with full operations access and an attributable audit trail.",
    kind: "card",
  },
  {
    id: "activity-log",
    group: "Governance",
    label: "Activity log",
    description: "Review every change recorded in the audit trail.",
    kind: "nav-action",
  },
];

// ---------------------------------------------------------------------------
// Production readiness
// ---------------------------------------------------------------------------

// Three-state readiness pill. `ok` is true ONLY when every check passed; the
// absent/empty and any-failing cases are both `ok:false`, so the pill can never
// vacuously claim the store is launch-ready.
export type ProductionState = "ready" | "attention" | "unknown";
export type ProductionStatus = {
  ok: boolean;
  ready: boolean;
  state: ProductionState;
  label: string;
};

// Overall health pill for the readiness rail, derived from launch.checks.
// Fails NON-vacuously: an absent/empty check list is { ok:false, state:'unknown' },
// never ready, so the pill can never claim the store is launch-ready before the
// checks load or when there are none.
export function productionStatus(
  // The type requires a checks array (the launch payload always carries one);
  // the runtime still fails closed for null/undefined/empty passed dynamically.
  checks: ReadonlyArray<{ id?: string; ok?: boolean }>,
): ProductionStatus {
  if (!Array.isArray(checks) || checks.length === 0)
    return { ok: false, ready: false, state: "unknown", label: "Checking readiness" };
  const ok = checks.every((c) => !!c && c.ok === true);
  return ok
    ? { ok: true, ready: true, state: "ready", label: "Ready for orders" }
    : { ok: false, ready: false, state: "attention", label: "Needs attention" };
}

// Back-compat label helper: the label now lives on the ProductionStatus object,
// so this simply forwards it.
export function productionStatusLabel(status: ProductionStatus): string {
  return status.label;
}

// ---------------------------------------------------------------------------
// Save bar
// ---------------------------------------------------------------------------

export type SaveBarState = { dirty: boolean; label: string };

// The single store-settings SaveBar is dirty exactly when there is a pending
// `edit` object carrying at least one changed field. A null/undefined edit is
// clean, and so is an empty {} (nothing to save). Returns to clean the moment
// edit is reset after a save or discard. The label mirrors that decision:
// "No unsaved changes" when clean, otherwise a dirty prompt.
export function saveBarState(edit: unknown): SaveBarState {
  const dirty =
    !!edit &&
    typeof edit === "object" &&
    Object.keys(edit as Record<string, unknown>).length > 0;
  return { dirty, label: dirty ? "Unsaved changes" : "No unsaved changes" };
}

// ---------------------------------------------------------------------------
// Private customer invites
// ---------------------------------------------------------------------------

export type InviteStatus = "used" | "revoked" | "expired" | "pending";

export type InviteLike = {
  phone?: string;
  purpose?: string;
  reference?: string;
  usedAt?: unknown;
  revokedAt?: unknown;
  // The API sends a numeric ms timestamp (the pre-refactor code compared
  // `expires <= Date.now()`); fixtures may use an ISO string. Both are accepted.
  expires?: number | string | null;
};

// Mirrors the pre-refactor status ladder exactly:
//   usedAt -> Used, revokedAt -> Revoked, expires<=now -> Expired, else Pending.
// Deterministic against the supplied `now`; null-safe. `expires` is accepted as
// a numeric ms timestamp (production shape) or an ISO string (parsed).
export function inviteStatus(
  invite: InviteLike | null | undefined,
  now: number,
): InviteStatus {
  if (!invite) return "expired";
  if (invite.usedAt) return "used";
  if (invite.revokedAt) return "revoked";
  const expiresMs =
    typeof invite.expires === "number"
      ? invite.expires
      : typeof invite.expires === "string"
        ? Date.parse(invite.expires)
        : NaN;
  if (Number.isFinite(expiresMs) && expiresMs <= now) return "expired";
  return "pending";
}

// Capitalised display label matching the pre-refactor wording.
export function inviteStatusLabel(status: InviteStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

// A pending invite is the only one that may be revoked — the same guard the
// pre-refactor page used to decide whether to render the Revoke button.
export function canRevokeInvite(
  invite: InviteLike | null | undefined,
  now: number,
): boolean {
  return inviteStatus(invite, now) === "pending";
}

// Newest-first, capped at the most recent 50 — ordered by `expires` descending
// so the result does not depend on the input array's order. `expires` is
// accepted as a numeric ms timestamp (production shape) or an ISO string
// (parsed). Null/empty-safe.
export function recentInvites<T extends InviteLike>(
  invites?: ReadonlyArray<T> | null,
): T[] {
  if (!Array.isArray(invites)) return [];
  const expiresMs = (invite: T): number => {
    const expires = invite.expires;
    return typeof expires === "number"
      ? expires
      : typeof expires === "string"
        ? Date.parse(expires)
        : NaN;
  };
  return invites
    .slice()
    .sort((a, b) => (expiresMs(b) || 0) - (expiresMs(a) || 0))
    .slice(0, 50);
}

// ---------------------------------------------------------------------------
// Counts (never rendered as bare numeric literals)
// ---------------------------------------------------------------------------

// Number of active staff accounts. Null/empty-safe (defaults to 0).
export function activeStaffCount(
  staff?: ReadonlyArray<{ active?: boolean }> | null,
): number {
  if (!Array.isArray(staff)) return 0;
  return staff.filter((s) => !!s && s.active === true).length;
}

// Number of serviceable delivery pincodes. Mirrors
// data.serviceablePincodes?.length but returns 0 (not undefined) when the array
// is empty/absent. The type requires the settings object to carry the key; the
// runtime still returns 0 when the array is missing at runtime.
export function pincodeCount(
  data: { serviceablePincodes: unknown } | null,
): number {
  const p = data?.serviceablePincodes;
  return Array.isArray(p) ? p.length : 0;
}

// ---------------------------------------------------------------------------
// Field / section grouping guard
// ---------------------------------------------------------------------------

// The filtered spec slice a card owns, preserving the source spec order and
// dropping any key the section does not list. Empty for non-field sections.
export function sectionFields<T extends { key: string }>(
  sectionId: string,
  spec: ReadonlyArray<T>,
): T[] {
  const section = SETTINGS_SECTIONS.find((s) => s.id === sectionId);
  if (!section?.fields) return [];
  const owned = section.fields;
  return spec.filter((f) => owned.includes(f.key));
}

// Grouping guard used by the tests: proves every store-settings field lands in
// exactly one card and no card references a key the spec does not define.
//   grouped  = sectionId to the ordered filtered spec slice it owns
//   orphans  = spec keys assigned to no card section (should be empty)
//   unknown  = card field ids with no matching spec entry (should be empty)
export function groupedSettingsFields<T extends { key: string }>(
  spec: ReadonlyArray<T>,
): { grouped: Record<string, T[]>; orphans: string[]; unknown: string[] } {
  const grouped: Record<string, T[]> = {};
  const assigned = new Set<string>();
  const unknown: string[] = [];
  const specKeys = new Set(spec.map((f) => f.key));
  for (const section of SETTINGS_SECTIONS) {
    if (!section.fields) continue;
    for (const key of section.fields) {
      if (!specKeys.has(key)) unknown.push(key);
      else assigned.add(key);
    }
    grouped[section.id] = spec.filter((f) => section.fields!.includes(f.key));
  }
  const orphans = spec.map((f) => f.key).filter((k) => !assigned.has(k));
  return { grouped, orphans, unknown };
}

// ---------------------------------------------------------------------------
// Navigation / scroll-spy
// ---------------------------------------------------------------------------

// The sub-nav grouped by SettingsGroup in a fixed order, omitting empty groups.
export function navGroups(
  sections: ReadonlyArray<SettingsSection> = SETTINGS_SECTIONS,
): Array<{ group: SettingsGroup; sections: SettingsSection[] }> {
  const order: SettingsGroup[] = [
    "General",
    "Commerce",
    "Security",
    "Governance",
  ];
  return order
    .map((group) => ({
      group,
      sections: sections.filter((s) => s.group === group),
    }))
    .filter((g) => g.sections.length > 0);
}

// Scroll-spy tie-break. `orderedIds` is every observed card id in DOM order;
// `visibleIds` the subset currently intersecting the viewport. When scrolled to
// the very bottom the final card is forced active (it can never reach the top of
// the viewport); otherwise the topmost-in-DOM-order visible card wins.
export function pickActiveSection(
  orderedIds: ReadonlyArray<string>,
  visibleIds: ReadonlyArray<string>,
  atBottom = false,
): string | null {
  if (orderedIds.length === 0) return null;
  if (atBottom) return orderedIds[orderedIds.length - 1];
  for (const id of orderedIds) {
    if (visibleIds.includes(id)) return id;
  }
  return visibleIds[0] ?? null;
}
