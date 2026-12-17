// Pure, framework-free logic for the Business Console account menu, plus the two
// side-effecting session helpers the header and the sidebar share.
//
// This module deliberately imports NOTHING (no React, no DOM). `sessionStorage`
// and the `api` transport are only ever touched INSIDE function bodies, so the
// module is safely importable by the node test runner and every derivation
// (initials/displayName/roleLabel/accountMenuItems) is a deterministic pure
// function. Identity derivation and the logout sequence live here once so the
// two consumers — AccountMenu (header) and the .sidebar-foot button — can never
// drift apart.

// The signed-in user as it arrives from POST /api/admin/login's `user` field
// (server safeUser: the row minus passwordHash). Only the fields the menu reads
// are typed; everything else is ignored.
export type AccountUser = {
  name?: string;
  email?: string;
  role?: string;
} | null;

// Shown when no name is available — matches the "KA" mark the sidebar used
// before this change, so a session that predates persisting `user` still reads
// sensibly.
export const DEFAULT_INITIALS = "KA";
// Fallbacks for a missing name / role, mirroring the strings the sidebar
// hard-coded ("Kirana Admin" / "Administrator") before identity moved here.
export const DEFAULT_NAME = "Kirana Admin";
export const DEFAULT_ROLE = "Administrator";

// sessionStorage keys: the token (unchanged, pre-existing) and the user record
// (new). Kept together so both clear as one via clearSession().
export const SESSION_TOKEN_KEY = "kq-admin";
export const SESSION_USER_KEY = "kq-admin-user";

// First initial of the first word + first initial of the last word, uppercased.
// A single word yields one letter; empty/whitespace/missing yields the constant
// fallback. Uses spread so a leading surrogate-pair/emoji char is taken whole.
export function initials(name?: string | null): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return DEFAULT_INITIALS;
  const first = [...words[0]][0] ?? "";
  const last = words.length > 1 ? ([...words[words.length - 1]][0] ?? "") : "";
  const result = (first + last).toUpperCase();
  return result || DEFAULT_INITIALS;
}

// Human name for the menu header and the avatar's accessible name.
export function displayName(user?: AccountUser): string {
  const name = user?.name?.trim();
  return name ? name : DEFAULT_NAME;
}

// Human role label. Maps the stored "admin" role to "Administrator" (the label
// the console has always shown) and otherwise capitalises the raw role.
export function roleLabel(user?: AccountUser): string {
  const role = user?.role?.trim();
  if (!role) return DEFAULT_ROLE;
  if (role.toLowerCase() === "admin") return DEFAULT_ROLE;
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export type AccountMenuItemId = "settings" | "logout";
export type AccountMenuItem = { id: AccountMenuItemId; label: string };

// The account menu offers ONLY what the app can actually do today: the existing
// Settings page and the existing sign-out action. No "Profile" item — there is
// no per-user profile screen, so a link to one would be dead.
export function accountMenuItems(_user?: AccountUser): AccountMenuItem[] {
  return [
    { id: "settings", label: "Settings" },
    { id: "logout", label: "Sign out" },
  ];
}

type TokenSetter = (value: string) => void;
type UserSetter = (value: AccountUser) => void;

// Clear the persisted session. Removes BOTH the token and the user record and
// resets both React states, enforcing the invariant "token and user clear
// together". Called by the 401 handler, the change-password flow and signOut().
export function clearSession(setToken: TokenSetter, setUser: UserSetter): void {
  sessionStorage.removeItem(SESSION_TOKEN_KEY);
  sessionStorage.removeItem(SESSION_USER_KEY);
  setToken("");
  setUser(null);
}

// The single sign-out sequence used by both the header menu and the sidebar
// button: await the server logout FIRST (so the session row is invalidated
// server-side and the token can no longer authenticate), THEN clear the local
// session. Failures of the logout call are swallowed — a network error or the
// 204's empty body must never strand the user, so we always clear locally.
export async function signOut(
  api: (path: string, method?: string, body?: unknown) => Promise<unknown>,
  setToken: TokenSetter,
  setUser: UserSetter,
): Promise<void> {
  try {
    await api("/v1/auth/logout", "POST");
  } catch {
    // ignore — sign out locally even if the server call fails
  }
  clearSession(setToken, setUser);
}

// Persist the signed-in user record under SESSION_USER_KEY. Called by the login
// handler alongside the token persist so identity survives a reload; the single
// writer for the key that loadStoredUser() reads back.
export function saveUser(user: AccountUser): void {
  sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
}

// Read the persisted user record, tolerating an absent or corrupt value (e.g. a
// session stored before this change). Used to seed React state on load.
export function loadStoredUser(): AccountUser {
  try {
    const raw = sessionStorage.getItem(SESSION_USER_KEY);
    return raw ? (JSON.parse(raw) as AccountUser) : null;
  } catch {
    return null;
  }
}
