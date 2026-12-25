import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Bell,
  Package,
  Tags,
  ShoppingBag,
  Users,
  Wallet,
  Ticket,
  Banners,
  Settings,
  LogOut,
  Search,
  Plus,
  X,
  ArrowUpRight,
  ChevronRight,
  Warehouse,
  ClipboardList,
  MessageSquare,
  Layers,
  FileText,
  RefreshCw,
  CircleCheck,
  CircleDot,
  CircleAlert,
} from "./symbols";
import {
  money,
  label,
  date,
  columnsFor,
  cellText,
  rowCells,
  customerName,
  MONEY_COLUMNS,
  filterRows,
  listState,
  hasData,
  isListPage,
  countText,
} from "./listSearch";
import {
  deriveNotifications,
  visibleNotifications,
  unreadCount,
  markAllRead,
  formatUnreadCount,
  formatRelativeTime,
  type Notification,
} from "./notifications";
import {
  SETTINGS_SECTIONS,
  sectionFields,
  productionStatus,
  productionStatusLabel,
  activeStaffCount,
  pincodeCount,
  recentInvites,
  inviteStatus,
  inviteStatusLabel,
  canRevokeInvite,
} from "./settings";
import { SettingsPage } from "./settings.tsx";
import {
  RANGES,
  seriesForRange,
  formatBucketLabel,
  barHeight,
  maxTotal,
  emptyRangeMessage,
  type RangeKey,
} from "./salesChart";
import { storePulse } from "./overview";
import AccountMenu from "./AccountMenu";
import { demoLabel } from "./environment";
import {
  clearSession,
  displayName,
  initials,
  loadStoredUser,
  roleLabel,
  saveUser,
  signOut,
  type AccountUser,
} from "./account";
import {
  AccountSecurity,
  MfaChallenge,
  ResetPassword,
  SupabaseLogin,
  currentSupabase,
  useSupabaseSession,
  type AuthConfig,
} from "./supabaseAuth";
import "./style.css";
type Row = Record<string, any>;
type Field = {
  key: string;
  label?: string;
  type?: string;
  options?: string[];
  required?: boolean;
};
const fields: Record<string, Field[]> = {
  products: [
    { key: "name" },
    { key: "brand" },
    { key: "categoryId", type: "category" },
    { key: "unit" },
    { key: "price", type: "money" },
    { key: "mrp", type: "money" },
    { key: "stock", type: "number" },
    { key: "minQty", type: "number" },
    { key: "maxQty", type: "number" },
    { key: "gst", label: "GST %", type: "number" },
    { key: "color", type: "color" },
    { key: "icon" },
    { key: "image", label: "Image", type: "image", required: false },
    { key: "description", type: "textarea" },
    { key: "active", type: "checkbox" },
    { key: "featured", type: "checkbox" },
    {
      key: "reviewedForSale",
      label: "I verified the real pack size, price, tax and physical stock",
      type: "checkbox",
    },
  ],
  categories: [
    { key: "name" },
    { key: "icon" },
    { key: "color", type: "color" },
    { key: "sort", type: "number" },
    { key: "active", type: "checkbox" },
  ],
  coupons: [
    { key: "code" },
    { key: "title" },
    { key: "type", type: "select", options: ["fixed", "percent"] },
    {
      key: "value",
      label: "Value (paise for fixed, % for percent)",
      type: "number",
    },
    { key: "minSpend", type: "money" },
    { key: "maxDiscount", type: "money" },
    { key: "expires", type: "date" },
    { key: "active", type: "checkbox" },
  ],
  banners: [
    { key: "title" },
    { key: "subtitle" },
    { key: "cta" },
    { key: "categoryId", type: "category" },
    { key: "color", type: "color" },
    { key: "sort", type: "number" },
    { key: "active", type: "checkbox" },
  ],
  warehouses: [
    { key: "name" },
    { key: "address" },
    { key: "pincode" },
    { key: "active", type: "checkbox" },
  ],
  pages: [
    {
      key: "id",
      label: "Page",
      type: "select",
      options: ["privacy", "terms", "returns"],
    },
    { key: "title" },
    { key: "body", type: "textarea" },
  ],
  settings: [
    { key: "companyName" },
    { key: "tagline" },
    { key: "supportEmail", type: "email" },
    { key: "supportPhone" },
    { key: "deliveryFee", type: "money" },
    { key: "freeDeliveryAbove", type: "money" },
    { key: "minOrder", type: "money" },
    {
      key: "serviceablePincodes",
      label: "Delivery pincodes (comma separated)",
      type: "array",
    },
    { key: "primaryColor", type: "color" },
    { key: "accentColor", type: "color" },
  ],
  wallet: [
    { key: "userId", type: "customer" },
    { key: "amount", label: "Adjustment ₹ (negative to debit)", type: "money" },
    { key: "reason" },
  ],
};
const defaults: Record<string, Row> = {
  products: {
    name: "",
    brand: "",
    categoryId: "snacks",
    unit: "1 × 100 g",
    price: 10000,
    mrp: 12000,
    stock: 100,
    minQty: 1,
    maxQty: 100,
    gst: 0,
    color: "#285ba4",
    icon: "📦",
    image: "",
    description: "",
    active: true,
    featured: false,
  },
  categories: { name: "", icon: "📦", color: "#e8f0ff", sort: 9, active: true },
  coupons: {
    code: "",
    title: "",
    type: "fixed",
    value: 10000,
    minSpend: 100000,
    maxDiscount: 10000,
    expires: "2027-12-31",
    active: true,
  },
  banners: {
    title: "",
    subtitle: "",
    cta: "SHOP NOW",
    categoryId: "snacks",
    color: "#4b168a",
    sort: 2,
    active: true,
  },
  warehouses: { name: "", address: "", pincode: "122001", active: true },
  pages: { id: "privacy", title: "", body: "" },
  wallet: { userId: "demo-customer", amount: 10000, reason: "" },
};
const menu = [
  ["dashboard", "Overview", LayoutDashboard],
  ["products", "Products", Package],
  ["categories", "Categories", Layers],
  ["orders", "Orders", ShoppingBag],
  ["customers", "Customers", Users],
  ["coupons", "Coupons", Ticket],
  ["banners", "Banners", Banners],
  ["tickets", "Support", MessageSquare],
  ["product-requests", "Product requests", ClipboardList],
  ["verifications", "Shop verification", ClipboardList],
  ["warehouses", "Warehouses", Warehouse],
  ["pages", "Content pages", FileText],
  ["settings", "Settings", Settings],
  ["audit", "Activity log", ClipboardList],
] as const;
function App() {
  const [token, setToken] = useState(sessionStorage.getItem("kq-admin") || ""),
    [user, setUser] = useState<AccountUser>(loadStoredUser()),
    [page, setPage] = useState("dashboard"),
    [data, setData] = useState<any>(null),
    // Order-value chart range (KIRA-24). Client-side view switch over the one
    // dashboard payload — defaults to 7 days and is left untouched by
    // load()/Refresh so the chart keeps the store owner's selected view.
    [range, setRange] = useState<RangeKey>("7d"),
    [categories, setCategories] = useState<Row[]>([]),
    [customers, setCustomers] = useState<Row[]>([]),
    [search, setSearch] = useState(""),
    [loading, setLoading] = useState(false),
    // KIRA-52: true only when the latest page load failed. Never derived from
    // `error`, which run() also sets and clears for saves.
    [loadFailed, setLoadFailed] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [edit, setEdit] = useState<Row | null>(null),
    [detail, setDetail] = useState<Row | null>(null),
    [busy, setBusy] = useState(false),
    [environment, setEnvironment] = useState<Row>({}),
    [launch, setLaunch] = useState<Row | null>(null),
    [staff, setStaff] = useState<Row[]>([]),
    [invites, setInvites] = useState<Row[]>([]),
    [issuedInvite, setIssuedInvite] = useState<Row | null>(null),
    [notifications, setNotifications] = useState<Notification[]>([]),
    [notifOpen, setNotifOpen] = useState(false);
  const bellRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // KIRA-52: each load() takes an id; only the latest may write its results.
  const requestId = useRef(0);
  // The page on screen, so a save that finishes after navigation cannot reload
  // the page it started on over the new one.
  const pageRef = useRef(page);
  pageRef.current = page;
  // Supabase Auth (identity provider) when the API advertises it.
  const authCfg = useMemo<AuthConfig | null>(
    () =>
      environment.auth?.provider === "supabase"
        ? (environment.auth as AuthConfig)
        : null,
    [environment.auth?.url, environment.auth?.publishableKey],
  );
  const sb = useSupabaseSession(authCfg);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [authError, setAuthError] = useState("");
  useEffect(() => {
    if (!authCfg) return;
    sessionStorage.removeItem("kq-admin"); // legacy opaque token
    setToken(sb.token);
    if (!sb.token) return;
    // Load the API profile: the admin role is decided by the API, not the IdP.
    void fetch("/api/v1/me", { headers: { Authorization: `Bearer ${sb.token}` } })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw Error(j.error?.message || "Sign-in failed");
        return j.data;
      })
      .then(async (me) => {
        if (me.role !== "admin") {
          setAuthError("This account does not have access to the business console.");
          await currentSupabase()?.auth.signOut({ scope: "local" });
          return;
        }
        setAuthError("");
        saveUser(me);
        setUser(me);
      })
      .catch((e) => setAuthError((e as Error).message));
  }, [authCfg, sb.token]);
  // Product images go to Supabase Storage through the API (admin only).
  const uploadImage = async (file: File) => {
    const r = await fetch("/api/admin/uploads/product-image", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": file.type },
      body: file,
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error?.message || "Upload failed");
    return j.data.url as string;
  };
  const signOutEverywhere = async () => {
    await signOut(api, setToken, setUser);
    await currentSupabase()?.auth.signOut({ scope: "local" });
    setMfaRequired(false);
  };
  async function api(path: string, method = "GET", body?: any) {
    const r = await fetch("/api" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok) {
      if (r.status === 401 && token) {
        clearSession(setToken, setUser);
        void currentSupabase()?.auth.signOut({ scope: "local" });
      }
      if (r.status === 403 && j.error?.code === "mfa_required")
        setMfaRequired(true);
      throw Error(j.error?.message || "Request failed");
    }
    return j.data;
  }
  async function load() {
    if (page !== pageRef.current) return;
    const id = ++requestId.current;
    const latest = () => id === requestId.current;
    setLoading(true);
    setLoadFailed(false);
    setError("");
    try {
      const [d, c, u, readiness, accounts, customerInvites] = await Promise.all(
        [
          api("/admin/" + page),
          api("/admin/categories"),
          api("/admin/customers"),
          api("/admin/launch"),
          api("/admin/staff"),
          api("/admin/invites"),
        ],
      );
      if (!latest()) return;
      setData(d);
      setCategories(c);
      setCustomers(u);
      setLaunch(readiness);
      setStaff(accounts);
      setInvites(customerInvites);
    } catch (e) {
      if (!latest()) return;
      setError((e as Error).message);
      setLoadFailed(true);
    } finally {
      if (latest()) setLoading(false);
    }
  }
  useEffect(() => {
    void api("/v1/config")
      .then(setEnvironment)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (token) void load();
    setIssuedInvite(null);
  }, [page, token]);
  // The bell fetches the dashboard itself (the page-scoped `data` only carries
  // recentOrders/lowStock/openTickets on the dashboard page) and keeps its own
  // list. Single fetch per session — no polling. Cleaned up for StrictMode.
  useEffect(() => {
    if (!token) {
      setNotifications([]);
      setNotifOpen(false);
      return;
    }
    let cancelled = false;
    void api("/admin/dashboard")
      .then((d) => {
        if (!cancelled) setNotifications(deriveNotifications(d, Date.now()));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);
  // While the panel is open, Escape closes it and returns focus to the bell.
  useEffect(() => {
    if (!notifOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        bellRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [notifOpen]);
  const unread = unreadCount(notifications);
  const toggleNotifications = () => {
    if (notifOpen) {
      setNotifOpen(false);
    } else {
      // Opening marks the listed notifications read so the indicator clears.
      setNotifications((items) => markAllRead(items));
      setNotifOpen(true);
    }
  };
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const change = (p: string) => {
    setPage(p);
    setSearch("");
    setDetail(null);
    setEdit(null);
    setNotice("");
    // Re-selecting the current page does not rerun the [page, token] load
    // effect, so keep its data rather than leaving the screen blank.
    if (p !== page) {
      setData(null);
      setLoadFailed(false);
    }
  };
  const save = () =>
    run(async () => {
      await api(
        "/admin/" +
          page +
          (edit?.id && !edit?._new && page !== "settings" ? "/" + edit.id : ""),
        page === "settings" || (edit?.id && !edit?._new) ? "PUT" : "POST",
        edit,
      );
      setEdit(null);
      setNotice(
        "Changes saved. The customer app receives them when refreshed.",
      );
      await load();
    });
  const updateStatus = (row: Row, status: string) =>
    run(async () => {
      const d = await api(`/admin/${page}/${row.id}`, "PATCH", { status });
      setDetail(d);
      await load();
      setNotice("Status updated.");
    });
  if (!token && environment.authMode === undefined)
    return (
      <div className="login-shell">
        <div className="login-form">
          <p className="muted">Connecting to the Kirana Quick server…</p>
        </div>
      </div>
    );
  if (
    authCfg &&
    (!token || sb.stage === "recovery" || sb.stage === "invite" || mfaRequired)
  )
    return (
      <div className="login-shell">
        <div className="login-story">
          <div className="logo">
            K<span>Q</span>
          </div>
          <h1>
            Your store.
            <br />
            Your rules.
          </h1>
          <p>
            The home for your wholesale business.
            <br />
            Products, people and orders, together.
          </p>
          <div className="login-boxes">📦 🛍️ 🌾</div>
          <small>KIRANA QUICK · OPERATIONS</small>
        </div>
        <div className="login-form">
          {sb.stage === "recovery" || sb.stage === "invite" ? (
            <ResetPassword
              cfg={authCfg}
              invite={sb.stage === "invite"}
              onDone={() => {
                const welcome = sb.stage === "invite";
                window.history.replaceState(null, "", window.location.pathname);
                sb.setStage("signed-in");
                setNotice(
                  welcome
                    ? "Welcome! Your admin account is ready."
                    : "Password updated.",
                );
              }}
            />
          ) : mfaRequired && token ? (
            <>
              <span className="eyebrow">SECURITY REQUIRED</span>
              <h2>Turn on two-step sign-in</h2>
              <p className="muted">
                This console requires an authenticator app. Set it up once to
                continue.
              </p>
              <AccountSecurity
                cfg={authCfg}
                email={user?.email}
                onSignedOutEverywhere={() => void signOutEverywhere()}
              />
              <button
                className="primary"
                onClick={() => {
                  setMfaRequired(false);
                  void load();
                }}
              >
                Continue to the console
              </button>
            </>
          ) : sb.stage === "mfa" ? (
            <MfaChallenge cfg={authCfg} />
          ) : (
            <>
              <SupabaseLogin cfg={authCfg} />
              {authError && <div className="error">{authError}</div>}
            </>
          )}
          {environment.demoMode && (
            <div className="demo-note">
              {demoLabel(environment)}
              <br />
              <span>COD only · 24-hour delivery · Supabase Auth</span>
            </div>
          )}
        </div>
      </div>
    );
  if (!token)
    return (
      <div className="login-shell">
        <div className="login-story">
          <div className="logo">
            K<span>Q</span>
          </div>
          <h1>
            Your store.
            <br />
            Your rules.
          </h1>
          <p>
            The home for your wholesale business.
            <br />
            Products, people and orders, together.
          </p>
          <div className="login-boxes">📦 🛍️ 🌾</div>
          <small>KIRANA QUICK · OPERATIONS</small>
        </div>
        <form
          className="login-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(async () => {
              const r = await api(
                "/admin/login",
                "POST",
                Object.fromEntries(f),
              );
              sessionStorage.setItem("kq-admin", r.token);
              saveUser(r.user);
              setToken(r.token);
              setUser(r.user);
            });
          }}
        >
          <span className="eyebrow">WELCOME BACK</span>
          <h2>Sign in to your workspace</h2>
          <p className="muted">Manage Kirana Quick from one place.</p>
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          {error && <div className="error">{error}</div>}
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowUpRight size={18} />
          </button>
          {environment.demoMode && (
            <div className="demo-note">
              {demoLabel(environment)}
              <br />
              <span>COD only · 24-hour delivery · Demo data / OTP</span>
            </div>
          )}
        </form>
      </div>
    );
  // KIRA-52: search what is on screen plus the record's values, never its
  // field names (see listSearch.ts).
  const allRows: Row[] = Array.isArray(data) ? data : [];
  const rows: Row[] = filterRows(allRows, search, (row) =>
    rowCells(page, row, { customers, categories }),
  );
  const isList = isListPage(page);
  const pageName = menu.find((x) => x[0] === page)?.[1] || label(page);
  const noun = pageName.toLowerCase();
  const state = listState({
    loading,
    failed: loadFailed,
    loaded: hasData(data),
    total: isList ? allRows.length : 1,
    shown: isList ? rows.length : 1,
  });
  const count = countText(rows.length, allRows.length, noun, search);
  // KIRA-88: Overview Store pulse wording (what needs attention first).
  const pulse = storePulse(page === "dashboard" ? data : null);
  function table(items: Row[], kind = page) {
    const columns = columnsFor(kind);
    const lookups = { customers, categories };
    const text = (c: string, row: Row) => cellText(kind, c, row, lookups);
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{label(c)}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((row) => (
              <tr key={row.id}>
                {columns.map((c, i) => (
                  <td key={c}>
                    {MONEY_COLUMNS.includes(c) ? (
                      <strong>{text(c, row)}</strong>
                    ) : c === "createdAt" ? (
                      text(c, row)
                    ) : c === "active" ? (
                      <span className={"badge " + (row[c] ? "green" : "gray")}>
                        {text(c, row)}
                      </span>
                    ) : c === "status" ? (
                      <span
                        className={
                          "badge " +
                          (row[c] === "cancelled"
                            ? "red"
                            : row[c] === "delivered" || row[c] === "resolved"
                              ? "green"
                              : "blue")
                        }
                      >
                        {text(c, row)}
                      </span>
                    ) : c === "categoryId" ? (
                      text(c, row)
                    ) : c === "customer" ? (
                      customerName(row, customers)
                    ) : i === 0 ? (
                      <div className="cell-name">
                        {row.icon && (
                          <span
                            className="product-icon"
                            style={
                              {
                                "--product-tint": row.color + "20",
                              } as React.CSSProperties
                            }
                          >
                            {row.icon}
                          </span>
                        )}
                        <div>
                          <strong>{String(row[c] ?? "—")}</strong>
                          {kind === "products" && (
                            <small>
                              {row.brand} · {row.unit}
                            </small>
                          )}
                        </div>
                      </div>
                    ) : (
                      text(c, row)
                    )}
                  </td>
                ))}
                <td>
                  {fields[kind] && kind !== "wallet" ? (
                    <button
                      className="text-button"
                      onClick={() => setEdit({ ...row })}
                    >
                      Edit
                    </button>
                  ) : [
                      "orders",
                      "customers",
                      "tickets",
                      "product-requests",
                      "verifications",
                      "referrals",
                    ].includes(kind) ? (
                    <button
                      className="text-button"
                      onClick={() => {
                        if (kind !== page) change(kind);
                        setDetail(row);
                      }}
                    >
                      View <ChevronRight size={14} />
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  // KIRA-52: "No … yet" only when the list really is empty.
  function emptyMessage(kind: string) {
    return (
      <div className="empty">
        <Package size={30} />
        <h3>No {label(kind).toLowerCase()} yet</h3>
        <p>New activity will appear here.</p>
      </div>
    );
  }
  // The sectioned Settings console. SettingsPage (settings.tsx) owns the layout —
  // sub-nav, anchored cards, right rail, the single SaveBar, the scroll-spy — and
  // is fed per-section content nodes built HERE so every form, api() call,
  // window.confirm(...) and validation attribute stays at its original call site.
  // The store-settings write path is unchanged: three Editor cards share ONE
  // `edit`/onChange and there is exactly ONE Save (in the SaveBar) issuing the
  // single existing PUT /api/admin/settings via save().
  function renderSettings() {
    const now = Date.now();
    const inviteEnabled = environment.authMode === "invite-password";
    // Customer access is gated on invite-password auth, exactly as before.
    const sections = SETTINGS_SECTIONS.filter((s) =>
      s.id === "customer-access" ? inviteEnabled : true,
    );
    const status = productionStatus(launch?.checks);
    const statusBadge =
      status.state === "ready"
        ? "green"
        : status.state === "attention"
          ? "red"
          : "gray";
    const storeCard = (id: string) => (
      <Editor
        value={edit || data}
        spec={sectionFields(id, fields.settings)}
        categories={categories}
        customers={customers}
        onChange={setEdit}
      />
    );
    const content: Record<string, React.ReactNode> = {
      "store-profile": storeCard("store-profile"),
      branding: storeCard("branding"),
      "ordering-delivery": (
        <>
          {storeCard("ordering-delivery")}
          <p className="muted">
            Delivery fees and order minimums are entered in rupees. COD only;
            delivery within 24 hours of ordering. Cancellation is allowed before
            dispatch. {pincodeCount(data)} delivery pincodes enabled.
          </p>
          <div className="settings-setup">
            {!environment.demoMode && (
              <div className="settings-setup-row">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    if (
                      !confirm(
                        "Apply the owner-approved Kirana Quick support contacts, Gurugram district coverage and 28 starter products with accepted prices/stock? This requires an empty production catalog and keeps ordering paused.",
                      )
                    )
                      return;
                    void run(async () => {
                      await api("/admin/owner-business", "POST", {
                        confirmOwnerInstructions: true,
                      });
                      await load();
                      setNotice(
                        "Owner-approved business data prepared. Review policy pages before opening orders.",
                      );
                    });
                  }}
                >
                  Apply owner-approved initial business data
                </button>
                <p className="muted">
                  Use this on an empty production catalog before loading generic
                  drafts. Repeating it preserves later edits. It does not open
                  ordering or approve policy pages.
                </p>
              </div>
            )}
            <div className="settings-setup-row">
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api("/admin/starter", "POST", {});
                    await load();
                    setNotice(
                      "Starter products are inactive. Review each item and draft policy before opening orders.",
                    );
                  })
                }
              >
                Load starter catalog and policy drafts
              </button>
            </div>
          </div>
        </>
      ),
      authentication: authCfg ? (
        <AccountSecurity
          cfg={authCfg}
          email={user?.email}
          onSignedOutEverywhere={() => clearSession(setToken, setUser)}
        />
      ) : (
        <form
          className="settings-form"
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            void run(async () => {
              await api("/admin/change-password", "POST", values);
              clearSession(setToken, setUser);
            });
          }}
        >
          <label>
            Current password
            <input
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <label>
            New password (at least 16 characters)
            <input
              name="newPassword"
              type="password"
              required
              minLength={16}
              autoComplete="new-password"
            />
          </label>
          <button className="secondary" disabled={busy}>
            Change password and sign out all sessions
          </button>
        </form>
      ),
      "staff-roles": (
        <>
          <p>
            Only the owner can add or deactivate staff. Each staff account has
            full operations access. Use individual accounts for an attributable
            audit trail.
          </p>
          {staff.length === 0 ? (
            <p className="muted">No named staff accounts yet.</p>
          ) : (
            <ul className="settings-list">
              {staff.map((account) => (
                <li key={account.id}>
                  <span>
                    <strong>{account.name}</strong>
                    <small>
                      {account.email} ·{" "}
                      {account.invitedAt && !account.joinedAt
                        ? "Invitation pending"
                        : account.active
                          ? "Active"
                          : "Inactive"}
                    </small>
                  </span>
                  {authCfg && account.invitedAt && !account.joinedAt && (
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await api(`/admin/staff/${account.id}/invite`, "POST");
                          await load();
                          setNotice(`Invitation re-sent to ${account.email}.`);
                        })
                      }
                    >
                      Resend invite
                    </button>
                  )}
                  {account.id !== "owner" && (
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await api("/admin/staff/" + account.id, "PATCH", {
                            active: !account.active,
                          });
                          await load();
                        })
                      }
                    >
                      {account.active ? "Deactivate" : "Reactivate"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form
            className="settings-form"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const values = Object.fromEntries(new FormData(form));
              void run(async () => {
                await api("/admin/staff", "POST", values);
                form.reset();
                await load();
                setNotice(
                  authCfg
                    ? `Invitation sent to ${values.email}. They choose their own password from the email link (valid for 1 hour).`
                    : "Named staff account created. Share its password privately.",
                );
              });
            }}
          >
            <label>
              Staff name
              <input name="name" required />
            </label>
            <label>
              Email
              <input name="email" type="email" required />
            </label>
            {!authCfg && (
              <label>
                Initial password
                <input
                  name="password"
                  type="password"
                  required
                  minLength={16}
                  autoComplete="new-password"
                />
              </label>
            )}
            <button className="secondary" disabled={busy}>
              {authCfg ? "Send admin invitation" : "Create staff account"}
            </button>
            {authCfg && (
              <p className="muted">
                The invitee gets an email from Kirana Quick, confirms it and
                chooses their own password. You never see or share it.
              </p>
            )}
          </form>
        </>
      ),
    };
    if (inviteEnabled) {
      content["customer-access"] = (
        <>
          <p>
            Only the owner can issue invites and recovery codes. Verify the
            customer privately before continuing. A mobile number is an account
            identifier; it has not been verified by SMS.
          </p>
          <form
            className="settings-form"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const values = Object.fromEntries(new FormData(form));
              setIssuedInvite(null);
              void run(async () => {
                const issued = await api("/admin/invites", "POST", {
                  phone: values.phone,
                  purpose: values.purpose,
                  identityConfirmed: values.identityConfirmed === "on",
                });
                setIssuedInvite(issued);
                form.reset();
                await load();
              });
            }}
          >
            <label>
              Customer mobile number
              <input
                name="phone"
                inputMode="tel"
                pattern="[6-9][0-9]{9}"
                maxLength={10}
                required
              />
            </label>
            <label>
              Purpose
              <select name="purpose">
                <option value="enroll">
                  Invite a new customer — valid for 72 hours
                </option>
                <option value="reset">
                  Recover an existing account — valid for 1 hour
                </option>
              </select>
            </label>
            <label className="settings-check">
              <input type="checkbox" name="identityConfirmed" required /> I
              verified this customer's identity and a private way to deliver the
              code.
            </label>
            <p className="muted">
              Recovery immediately signs out existing sessions and locks
              password login until the new recovery code is redeemed. A new code
              invalidates earlier codes for this number.
            </p>
            <button className="secondary" disabled={busy}>
              Issue private code
            </button>
          </form>
          {issuedInvite && (
            <div className="settings-code" role="status">
              <p>
                Code for +91 {issuedInvite.phone}. Share it privately with this
                customer only. It is shown once and cannot be retrieved after
                leaving this page.
              </p>
              <input
                aria-label="One-time private customer code"
                readOnly
                value={issuedInvite.code}
                onFocus={(e) => e.target.select()}
              />
              <p>
                Expires: {new Date(issuedInvite.expires).toLocaleString()}. The
                customer chooses their own password in the app.
              </p>
              <button
                className="text-button"
                onClick={() => setIssuedInvite(null)}
              >
                Hide code
              </button>
            </div>
          )}
          {recentInvites(invites).length === 0 ? (
            <p className="muted">No private codes issued yet.</p>
          ) : (
            <ul className="settings-list">
              {recentInvites(invites).map((invite) => (
                <li key={invite.reference}>
                  <span>
                    <strong>+91 {invite.phone}</strong>
                    <small>
                      {invite.purpose} ·{" "}
                      {inviteStatusLabel(inviteStatus(invite, now))}
                    </small>
                  </span>
                  {canRevokeInvite(invite, now) && (
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await api(
                            "/admin/invites/" + invite.reference,
                            "DELETE",
                          );
                          setIssuedInvite(null);
                          await load();
                        })
                      }
                    >
                      Revoke
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      );
    }
    const rail = (
      <>
        <div className="panel settings-rail-card">
          <div className="settings-rail-head">
            <span className="eyebrow">PRODUCTION READINESS</span>
            <span className={"badge " + statusBadge}>
              {productionStatusLabel(status)}
            </span>
          </div>
          <div className="settings-orders">
            <span
              className={
                "status-dot" + (launch?.ordersEnabled ? "" : " is-paused")
              }
            />
            {launch?.ordersEnabled ? "Orders are open" : "Orders are paused"}
          </div>
          <ul className="settings-checks">
            {launch?.checks?.map((check: Row) => (
              <li key={check.id} className={check.ok ? "is-ok" : ""}>
                {check.ok ? <CircleCheck size={15} /> : <CircleDot size={15} />}
                {label(check.id)}
              </li>
            ))}
          </ul>
          <div className="settings-rail-actions">
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                if (
                  !confirm(
                    "I have checked physical stock, prices, delivery capacity, support contacts and all published policies. Open customer orders?",
                  )
                )
                  return;
                void run(async () => {
                  await api("/admin/launch", "PUT", {
                    ordersEnabled: true,
                    businessReviewed: true,
                  });
                  await load();
                });
              }}
            >
              Review and open orders
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api("/admin/launch", "PUT", { ordersEnabled: false });
                  await load();
                })
              }
            >
              Pause orders
            </button>
          </div>
          <p className="muted">
            Business approval is separate from Jenkins release approval. Review
            the starter data before accepting customer orders.
          </p>
        </div>
        <div className="panel settings-rail-card">
          <span className="eyebrow">AT A GLANCE</span>
          <div className="settings-metrics">
            <div className="settings-metric">
              <strong>{activeStaffCount(staff)}</strong>
              <span className="muted">Active staff</span>
            </div>
            <div className="settings-metric">
              <strong>{pincodeCount(data)}</strong>
              <span className="muted">Delivery pincodes</span>
            </div>
          </div>
        </div>
      </>
    );
    return (
      <SettingsPage
        sections={sections}
        content={content}
        rail={rail}
        edit={edit}
        busy={busy}
        onSave={() => void save()}
        onDiscard={() => setEdit(null)}
        onNavigate={change}
      />
    );
  }
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <div className="logo small">
            K<span>Q</span>
          </div>
          <div>
            Kirana Quick<small>BUSINESS CONSOLE</small>
          </div>
        </div>
        <div className="workspace">
          <span className="store-icon">🏪</span>
          <div>
            Your workspace
            <small>
              {environment.demoMode ? "Demonstration" : "Customer pilot"}
            </small>
          </div>
          <span className="status-dot" />
        </div>
        <nav>
          {menu.map(([key, name, Icon]) => (
            <button
              key={key}
              className={page === key ? "selected" : ""}
              onClick={() => change(key)}
            >
              <Icon size={19} />
              {name}
              {key === "tickets" && data?.openTickets > 0 ? (
                <span>{data.openTickets}</span>
              ) : null}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="avatar">{initials(user?.name)}</div>
          <div>
            {displayName(user)}
            <small>{roleLabel(user)}</small>
          </div>
          <button
            aria-label="Sign out"
            onClick={() => void signOutEverywhere()}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} />{" "}
            {menu.find((x) => x[0] === page)?.[1]}
          </div>
          <div className="header-right">
            <button
              ref={bellRef}
              type="button"
              className={`icon-button notif-bell${notifOpen ? " is-open" : ""}`}
              aria-haspopup="menu"
              aria-expanded={notifOpen}
              aria-label={
                unread > 0
                  ? `Notifications, ${formatUnreadCount(unread)} unread`
                  : "Notifications"
              }
              onClick={toggleNotifications}
            >
              <Bell size={18} />
              {unread > 0 && (
                <span className="badge notif-badge">
                  {formatUnreadCount(unread)}
                </span>
              )}
            </button>
            {notifOpen && (
              <>
                <div
                  className="overlay notif-overlay"
                  role="button"
                  tabIndex={0}
                  aria-label="Close notifications"
                  onClick={() => setNotifOpen(false)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" ||
                      e.key === " " ||
                      e.key === "Escape"
                    ) {
                      e.preventDefault();
                      setNotifOpen(false);
                    }
                  }}
                />
                <div
                  className="panel notif-panel"
                  role="menu"
                  aria-label="Recent notifications"
                >
                  <div className="notif-head">Notifications</div>
                  {notifications.length === 0 ? (
                    <div className="notif-empty">
                      You're all caught up. New activity will appear here.
                    </div>
                  ) : (
                    visibleNotifications(notifications).map((n) => (
                      <div className="notif-item" role="menuitem" key={n.id}>
                        <strong>{n.title}</strong>
                        <p>{n.body}</p>
                        <small>
                          {formatRelativeTime(n.timestamp, Date.now())}
                        </small>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
            <span className="demo-pill">
              <span className="status-dot" />{" "}
              {environment.demoMode ? "Demo environment" : "Production pilot"}
            </span>
            <span>
              {new Date().toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
            <AccountMenu
              user={user}
              onSettings={() => change("settings")}
              onSignOut={() => void signOutEverywhere()}
            />
          </div>
        </header>
        <div className="main-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">YOUR BUSINESS AT A GLANCE</span>
              <h1>
                {page === "dashboard"
                  ? "Good day, Kirana Admin"
                  : menu.find((x) => x[0] === page)?.[1]}
              </h1>
              <p className="muted">
                {page === "dashboard"
                  ? "Here's what's happening with your store."
                  : page === "products"
                    ? "Keep your shelves stocked and your catalog up to date."
                    : page === "orders"
                      ? "Track every order, from checkout to your customer’s shop."
                      : "Manage your store with changes that sync to the customer app."}
              </p>
            </div>
            <div className="heading-actions">
              <button
                className="secondary"
                onClick={() => void load()}
                disabled={loading}
              >
                <RefreshCw size={16} /> Refresh
              </button>
              {fields[page] && page !== "settings" && (
                <button
                  className="primary"
                  onClick={() => setEdit({ ...defaults[page], _new: true })}
                >
                  <Plus size={17} />
                  {page === "wallet"
                    ? "Adjustment"
                    : "Add " +
                      (page === "categories" ? "category" : page.slice(0, -1))}
                </button>
              )}
            </div>
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="notice" role="status">
              {notice}
            </div>
          )}
          {/* KIRA-52: screen readers hear the list count; kept outside the
              loading conditional so the live region persists. */}
          <div className="sr-only" role="status" aria-live="polite">
            {isList &&
            (state === "rows" || state === "no-matches" || state === "empty")
              ? count
              : ""}
          </div>
          {state === "loading" ? (
            <div className="loading">Loading your workspace…</div>
          ) : state === "failed" ? (
            <section className="panel">
              <div className="empty">
                <CircleAlert size={30} />
                <h3>Couldn't load {noun}</h3>
                <p>Check your connection, then try again.</p>
                <button
                  type="button"
                  className="secondary empty-action"
                  onClick={() => void load()}
                >
                  <RefreshCw size={16} /> Try again
                </button>
              </div>
            </section>
          ) : page === "dashboard" && data ? (
            <>
              <div className="stats">
                {[
                  [
                    "Order value",
                    money(data.revenue),
                    "Excludes cancelled orders",
                    Wallet,
                    "orders",
                  ],
                  [
                    "Total orders",
                    data.orders,
                    "Across all customers",
                    ShoppingBag,
                    "orders",
                  ],
                  [
                    "Customers",
                    data.customers,
                    "Registered stores",
                    Users,
                    "customers",
                  ],
                  [
                    "Low stock",
                    data.lowStock,
                    "Products below 20 units",
                    Package,
                    "products",
                  ],
                ].map(([title, value, desc, Icon, target]: any) => (
                  // KIRA-88: each card opens its matching page.
                  <button
                    type="button"
                    className="stat"
                    key={title}
                    onClick={() => change(target)}
                  >
                    <span className="stat-top">
                      {title}
                      <Icon size={18} />
                    </span>
                    <strong>{value}</strong>
                    <small>{desc}</small>
                  </button>
                ))}
              </div>
              <div className="charts">
                <section className="panel sales">
                  <div className="panel-title">
                    <h3>Order value</h3>
                    <div
                      className="range-switch"
                      role="group"
                      aria-label="Order value range"
                    >
                      {RANGES.map((r) => (
                        <button
                          key={r.key}
                          type="button"
                          className={
                            "range-btn" + (range === r.key ? " selected" : "")
                          }
                          aria-pressed={range === r.key}
                          onClick={() => setRange(r.key)}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="muted sales-subtitle">
                    Total value of orders (excludes cancelled orders).
                  </p>
                  {(() => {
                    const series = seriesForRange(data, range);
                    // KIRA-88: an all-zero range says so instead of drawing
                    // empty bars that look like data.
                    const emptyText = emptyRangeMessage(series, range);
                    return emptyText ? (
                      <p className="empty sales-empty">{emptyText}</p>
                    ) : (
                      <div className="bars">
                        {series.map((v) => (
                          <div key={v.key}>
                            <span>{money(v.total)}</span>
                            <div
                              className="bar"
                              style={{
                                height: barHeight(v.total, maxTotal(series)),
                              }}
                            />
                            <small>{formatBucketLabel(v.key, range)}</small>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </section>
                <section className="panel checklist">
                  <div className="panel-title">
                    <h3>Store pulse</h3>
                    <span className="badge green">Live data</span>
                  </div>
                  <h2>{pulse.heading}</h2>
                  <p className="muted">
                    A little attention keeps your business moving.
                  </p>
                  <button
                    onClick={() => change("products")}
                    className={pulse.stockWaiting ? "attention" : undefined}
                  >
                    <Package size={18} />
                    <span>
                      Review your inventory
                      <small>{pulse.stockText}</small>
                    </span>
                    <ChevronRight size={18} />
                  </button>
                  <button
                    onClick={() => change("tickets")}
                    className={pulse.ticketsWaiting ? "attention" : undefined}
                  >
                    <MessageSquare size={18} />
                    <span>
                      Help your customers
                      <small>{pulse.ticketsText}</small>
                    </span>
                    <ChevronRight size={18} />
                  </button>
                </section>
              </div>
              <section className="panel">
                <div className="panel-title">
                  <h3>Recent orders</h3>
                  <button
                    className="text-button"
                    onClick={() => change("orders")}
                  >
                    View all orders <ArrowUpRight size={15} />
                  </button>
                </div>
                {data.recentOrders?.length
                  ? table(data.recentOrders, "orders")
                  : emptyMessage("orders")}
              </section>
            </>
          ) : page === "settings" && data ? (
            renderSettings()
          ) : (
            <section className="panel">
              <div className="panel-title">
                <h3>{count}</h3>
                <div className="search">
                  <Search size={17} />
                  <input
                    ref={searchRef}
                    aria-label="Search records"
                    placeholder="Search records…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
              {state === "empty" ? (
                emptyMessage(page)
              ) : state === "no-matches" ? (
                <div className="empty">
                  <Search size={30} />
                  <h3>No matches for '{search.trim()}'</h3>
                  <p>
                    Try a name, status, date or amount as shown in the list.
                  </p>
                  <button
                    type="button"
                    className="secondary empty-action"
                    onClick={() => {
                      setSearch("");
                      searchRef.current?.focus();
                    }}
                  >
                    <X size={16} /> Clear search
                  </button>
                </div>
              ) : (
                table(rows)
              )}
            </section>
          )}
          <footer>
            Kirana Quick ·{" "}
            {environment.demoMode ? "Demo workspace" : "Operations"}{" "}
            <span>All amounts in INR</span>
          </footer>
        </div>
      </main>
      {edit && page !== "settings" && (
        <div className="overlay">
          <section className="drawer">
            <div className="drawer-head">
              <div>
                <span className="eyebrow">{label(page)}</span>
                <h2>{edit.id ? "Edit record" : "Create record"}</h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setEdit(null)}
                aria-label="Close editor"
              >
                <X />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <Editor
                value={edit}
                spec={fields[page]}
                categories={categories}
                customers={customers}
                onChange={setEdit}
                upload={authCfg ? uploadImage : undefined}
              />
              {error && <div className="error">{error}</div>}
              <div className="form-actions">
                {edit.id && (
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Deactivate or remove this record?"))
                        void run(async () => {
                          await api(`/admin/${page}/${edit.id}`, "DELETE");
                          setEdit(null);
                          await load();
                        });
                    }}
                  >
                    Remove
                  </button>
                )}
                <button className="primary" disabled={busy}>
                  {busy ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {detail && (
        <div className="overlay">
          <section className="drawer">
            <div className="drawer-head">
              <div>
                <span className="eyebrow">{label(page)}</span>
                <h2>{detail.subject || detail.name || detail.id}</h2>
              </div>
              <button
                className="icon-button"
                aria-label="Close detail"
                onClick={() => setDetail(null)}
              >
                <X />
              </button>
            </div>
            {error && <div className="error">{error}</div>}
            {page === "orders" ? (
              <>
                <span className="badge blue">{label(detail.status)}</span>
                <h3>{money(detail.total)}</h3>
                <p>
                  {detail.address?.name} · {detail.address?.phone}
                  <br />
                  {detail.address?.line1}, {detail.address?.city}{" "}
                  {detail.address?.pincode}
                </p>
                <div className="detail-items">
                  {detail.items?.map((p: Row) => (
                    <div key={p.id}>
                      <span>
                        {p.icon} {p.name}
                        <small>
                          {p.quantity} × {money(p.price)}
                        </small>
                      </span>
                      <strong>{money(p.price * p.quantity)}</strong>
                    </div>
                  ))}
                </div>
                <p>
                  Subtotal: {money(detail.subtotal)}
                  <br />
                  Discount: −{money(detail.discount)}
                  <br />
                  Delivery: {money(detail.deliveryFee)}
                  <br />
                  Payment: {detail.paymentMethod} / {detail.paymentStatus}
                </p>
                {detail.deliveryDueAt && (
                  <p>
                    Delivery due:{" "}
                    {new Date(detail.deliveryDueAt).toLocaleString()}
                  </p>
                )}
                {detail.cancellationPolicy && (
                  <p>{detail.cancellationPolicy}</p>
                )}
                {detail.paymentMethod === "cod" &&
                  detail.paymentStatus === "pending" && (
                    <p>
                      Cash collection is pending. Marking delivered does not
                      confirm payment.
                    </p>
                  )}
                {detail.status === "delivered" &&
                  detail.paymentMethod === "cod" &&
                  detail.paymentStatus === "pending" && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        if (
                          !confirm(
                            "Confirm you physically received " +
                              money(detail.total) +
                              " for this order?",
                          )
                        )
                          return;
                        void run(async () => {
                          setDetail(
                            await api(
                              "/admin/orders/" + detail.id + "/collection",
                              "POST",
                              {
                                amount: detail.total,
                                reference: f.get("reference"),
                              },
                            ),
                          );
                          await load();
                          setNotice(
                            "Cash receipt recorded in the audit trail.",
                          );
                        });
                      }}
                    >
                      <label>
                        Receipt / collection reference
                        <input name="reference" required maxLength={240} />
                      </label>
                      <button className="primary" disabled={busy}>
                        Record received cash: {money(detail.total)}
                      </button>
                    </form>
                  )}
                <h3>Timeline</h3>
                {detail.timeline.map((t: Row, i: number) => (
                  <p key={i}>
                    ● {label(t.status)} · {new Date(t.at).toLocaleString()}
                  </p>
                ))}
                <div className="form-actions">
                  {["placed", "confirmed", "packed"].includes(
                    detail.status,
                  ) && (
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() => {
                        if (confirm("Cancel this order and restore inventory?"))
                          void updateStatus(detail, "cancelled");
                      }}
                    >
                      Cancel order
                    </button>
                  )}
                  {(
                    {
                      placed: "confirmed",
                      confirmed: "packed",
                      packed: "out-for-delivery",
                      "out-for-delivery": "delivered",
                    } as Row
                  )[detail.status] && (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        void updateStatus(
                          detail,
                          (
                            {
                              placed: "confirmed",
                              confirmed: "packed",
                              packed: "out-for-delivery",
                              "out-for-delivery": "delivered",
                            } as Row
                          )[detail.status],
                        )
                      }
                    >
                      Mark{" "}
                      {
                        (
                          {
                            placed: "confirmed",
                            confirmed: "packed",
                            packed: "out-for-delivery",
                            "out-for-delivery": "delivered",
                          } as Row
                        )[detail.status]
                      }
                    </button>
                  )}
                </div>
              </>
            ) : page === "tickets" ? (
              <>
                <span className="badge blue">{detail.status}</span>
                <div className="messages">
                  {detail.messages.map((m: Row) => (
                    <div
                      className={m.role === "support" ? "support" : ""}
                      key={m.id}
                    >
                      <small>
                        {label(m.role)} · {date(m.at)}
                      </small>
                      <p>{m.text}</p>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void run(async () => {
                      setDetail(
                        await api(
                          `/admin/tickets/${detail.id}/reply`,
                          "POST",
                          Object.fromEntries(f),
                        ),
                      );
                      await load();
                    });
                  }}
                >
                  <label>
                    Reply
                    <textarea name="message" required />
                  </label>
                  <label>
                    Status
                    <select name="status">
                      <option value="open">Open</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </label>
                  <button className="primary" disabled={busy}>
                    Send reply
                  </button>
                </form>
              </>
            ) : page === "verifications" ? (
              <>
                <p>
                  {detail.businessName}
                  <br />
                  {detail.shopAddress}
                  <br />
                  GST: {detail.gstNumber || "Not provided"}
                  <br />
                  Demo document reference: {detail.documentReference}
                </p>
                <span className="badge blue">{detail.status}</span>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    void run(async () => {
                      setDetail(
                        await api(
                          `/admin/verifications/${detail.id}`,
                          "PATCH",
                          Object.fromEntries(form),
                        ),
                      );
                      await load();
                    });
                  }}
                >
                  <label>
                    Review note
                    <input name="note" required />
                  </label>
                  <label>
                    Decision
                    <select name="status">
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </label>
                  <button className="primary" disabled={busy}>
                    Save decision
                  </button>
                </form>
              </>
            ) : page === "referrals" ? (
              <>
                <p>
                  Referrer:{" "}
                  {customers.find((c) => c.id === detail.referrerId)?.name ||
                    detail.referrerId}
                </p>
                <p>Reward: {money(detail.reward)} for each store</p>
                <p>Status: {detail.status}</p>
                <button
                  className="primary"
                  disabled={busy || detail.status !== "pending"}
                  onClick={() =>
                    void run(async () => {
                      setDetail(
                        await api(
                          `/admin/referrals/${detail.id}/reward`,
                          "POST",
                        ),
                      );
                      await load();
                    })
                  }
                >
                  Issue demo reward
                </button>
                <p>A delivered order is required before issuing the reward.</p>
              </>
            ) : page === "customers" ? (
              <>
                <p>
                  {detail.businessName}
                  <br />
                  {detail.phone}
                  <br />
                  {detail.email}
                </p>
                <h3>Wallet: {money(detail.walletBalance)}</h3>
                <p>
                  {detail.orderCount} orders ·{" "}
                  {detail.active ? "Active" : "Inactive"}
                </p>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await api(`/admin/customers/${detail.id}`, "PATCH", {
                        active: !detail.active,
                      });
                      setDetail({ ...detail, active: !detail.active });
                      await load();
                    })
                  }
                >
                  {detail.active ? "Deactivate" : "Activate"} customer
                </button>
              </>
            ) : page === "product-requests" ? (
              <>
                <p>{detail.quantity} units requested</p>
                <p>{detail.notes}</p>
                <label>
                  Status
                  <select
                    value={detail.status}
                    onChange={(e) => void updateStatus(detail, e.target.value)}
                  >
                    {["new", "reviewing", "sourced", "unavailable"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
function Editor({
  value,
  spec,
  categories,
  customers,
  onChange,
  upload,
}: {
  value: Row;
  spec: Field[];
  categories: Row[];
  customers: Row[];
  onChange: (r: Row) => void;
  upload?: (file: File) => Promise<string>;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  return (
    <div className="editor">
      {spec.map((f) => {
        const t = f.type || "text",
          v = value[f.key] ?? "",
          set = (v: any) => onChange({ ...value, [f.key]: v });
        return (
          <label
            key={f.key}
            className={
              t === "textarea" || t === "array"
                ? "wide"
                : t === "checkbox"
                  ? "check"
                  : ""
            }
          >
            {f.label || label(f.key)}
            {t === "image" ? (
              <span className="image-field">
                {v && <img src={v} alt="" width={64} height={64} />}
                <input
                  type="url"
                  placeholder="https://… or upload"
                  value={v}
                  onChange={(e) => set(e.target.value)}
                />
                {upload && (
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      setUploadError("");
                      try {
                        set(await upload(file));
                      } catch (err) {
                        setUploadError((err as Error).message);
                      } finally {
                        setUploading(false);
                        e.target.value = "";
                      }
                    }}
                  />
                )}
                {uploading && <small className="muted">Uploading…</small>}
                {uploadError && <small className="error">{uploadError}</small>}
              </span>
            ) : t === "textarea" ? (
              <textarea
                value={v}
                required={f.required !== false}
                onChange={(e) => set(e.target.value)}
              />
            ) : t === "select" || t === "category" || t === "customer" ? (
              <select value={v} required onChange={(e) => set(e.target.value)}>
                {t === "select"
                  ? f.options?.map((x) => <option key={x}>{x}</option>)
                  : (t === "category" ? categories : customers).map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
              </select>
            ) : t === "checkbox" ? (
              <input
                type="checkbox"
                checked={!!v}
                onChange={(e) => set(e.target.checked)}
              />
            ) : (
              <input
                type={
                  t === "money" || t === "number"
                    ? "number"
                    : t === "array"
                      ? "text"
                      : t
                }
                step={t === "money" ? "0.01" : t === "number" ? "1" : undefined}
                required={f.required !== false}
                value={
                  t === "money"
                    ? v / 100
                    : t === "array"
                      ? Array.isArray(v)
                        ? v.join(", ")
                        : v
                      : v
                }
                onChange={(e) =>
                  set(
                    t === "money"
                      ? Math.round(Number(e.target.value) * 100)
                      : t === "number"
                        ? Number(e.target.value)
                        : t === "array"
                          ? e.target.value.split(",").map((s) => s.trim())
                          : e.target.value,
                  )
                }
              />
            )}
          </label>
        );
      })}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
