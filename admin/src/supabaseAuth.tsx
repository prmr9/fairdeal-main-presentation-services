// Supabase Auth for the Business Console.
//
// The API publishes its identity-provider settings at GET /api/v1/config
// (`auth.url` + the PUBLIC publishable key), so no secret ever ships in this
// bundle. Supabase handles password hashing, sessions, refresh-token rotation,
// email verification, password recovery and TOTP MFA; the API validates the
// Supabase JWT and decides what the user may do (admin role lives in the API).
import { useEffect, useState, type FormEvent } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ArrowUpRight, KeyRound, ShieldCheck } from "lucide-react";
import { authReturnUrl } from "./environment";

export type AuthConfig = {
  provider: "supabase";
  url: string;
  publishableKey: string;
  adminRequiresMfa: boolean;
  passwordMinLength: number;
  adminReturnUrl?: string;
};

// Invitation / recovery links land as `#access_token=…&type=invite|recovery`.
// Read the type before the client consumes and clears the URL fragment.
const landingType =
  typeof window !== "undefined"
    ? new URLSearchParams(window.location.hash.slice(1)).get("type")
    : null;
let client: SupabaseClient | null = null;
export function supabaseFor(cfg: AuthConfig): SupabaseClient {
  if (!client)
    client = createClient(cfg.url, cfg.publishableKey, {
      auth: {
        // Tab-scoped like the previous console session; closes with the tab.
        storage: window.sessionStorage,
        storageKey: "kq-admin-auth",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true, // invitation + password-recovery links
        // Implicit flow: server-sent invitations and reset links carry the
        // session in the URL fragment, so they work in a new tab or browser
        // (PKCE would need a verifier stored in the tab that asked).
        flowType: "implicit",
      },
    });
  return client;
}
export const currentSupabase = () => client;

export type AuthStage = "signed-out" | "mfa" | "recovery" | "invite" | "signed-in";

/** Tracks the Supabase session and the step the console must show. */
export function useSupabaseSession(cfg: AuthConfig | null) {
  const [stage, setStage] = useState<AuthStage>("signed-out");
  const [token, setToken] = useState("");
  useEffect(() => {
    if (!cfg) return;
    const sb = supabaseFor(cfg);
    let alive = true;
    const evaluate = async (event?: string) => {
      const { data } = await sb.auth.getSession();
      const session = data.session;
      if (!alive) return;
      if (event === "PASSWORD_RECOVERY" || (landingType === "recovery" && session && !event)) {
        setStage("recovery");
        return;
      }
      if (landingType === "invite" && session) {
        // First visit from an invitation: choose a password before anything else.
        setStage((s) => (s === "signed-in" ? s : "invite"));
        setToken(session.access_token);
        return;
      }
      if (!session) {
        setToken("");
        setStage("signed-out");
        return;
      }
      // An enrolled second factor must be verified before the API is used.
      const aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!alive) return;
      if (aal.data?.nextLevel === "aal2" && aal.data.currentLevel !== "aal2") {
        setToken("");
        setStage("mfa");
        return;
      }
      setToken(session.access_token);
      setStage((s) => (s === "recovery" || s === "invite" ? s : "signed-in"));
    };
    void evaluate();
    const { data } = sb.auth.onAuthStateChange((event) => {
      // Defer: Supabase forbids awaiting its own calls inside this callback.
      setTimeout(() => void evaluate(event), 0);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [cfg]);
  return { stage, setStage, token };
}

const friendly = (e: unknown) => {
  const msg = (e as Error)?.message ?? "Something went wrong";
  if (/invalid login credentials/i.test(msg)) return "Incorrect email or password.";
  if (/email not confirmed/i.test(msg)) return "Confirm your email address first (check your inbox).";
  if (/rate limit|too many/i.test(msg)) return "Too many attempts. Please wait a few minutes and try again.";
  return msg;
};

export function SupabaseLogin({ cfg }: { cfg: AuthConfig }) {
  const sb = supabaseFor(cfg);
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "login") {
        const { error } = await sb.auth.signInWithPassword({ email: f.email.trim(), password: f.password });
        if (error) throw error;
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(f.email.trim(), {
          redirectTo: authReturnUrl(cfg, window.location.origin),
        });
        if (error) throw error;
        setNotice("If that email has an account, a password-reset link is on its way.");
      }
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <span className="eyebrow">{mode === "login" ? "WELCOME BACK" : "RESET PASSWORD"}</span>
      <h2>{mode === "login" ? "Sign in to your workspace" : "Forgot your password?"}</h2>
      <p className="muted">
        {mode === "login"
          ? "Secured by Supabase Auth · email verification · optional 2-step sign-in."
          : "We will email you a one-time link to choose a new password."}
      </p>
      <form className="auth-inner" onSubmit={submit}>
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        {mode === "login" && (
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
        )}
        {error && <div className="error">{error}</div>}
        {notice && <div className="notice">{notice}</div>}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Send reset link"} <ArrowUpRight size={18} />
        </button>
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setMode(mode === "login" ? "forgot" : "login");
            setError("");
            setNotice("");
          }}
        >
          {mode === "login" ? "Forgot password?" : "Back to sign in"}
        </button>
      </form>
    </>
  );
}

export function MfaChallenge({ cfg }: { cfg: AuthConfig }) {
  const sb = supabaseFor(cfg);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="auth-inner"
      onSubmit={async (e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get("code") ?? "").trim();
        setBusy(true);
        setError("");
        try {
          const factors = await sb.auth.mfa.listFactors();
          const totp = factors.data?.totp?.[0];
          if (!totp) throw Error("No authenticator is enrolled for this account.");
          const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: totp.id, code });
          if (error) throw error;
        } catch (err) {
          setError(/invalid/i.test((err as Error).message) ? "That code is not valid. Try the current one." : friendly(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <span className="eyebrow">TWO-STEP SIGN-IN</span>
      <h2>
        <ShieldCheck size={22} /> Enter your authenticator code
      </h2>
      <p className="muted">Open your authenticator app and enter the 6-digit code for Kirana Quick.</p>
      <label>
        6-digit code
        <input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required autoFocus />
      </label>
      {error && <div className="error">{error}</div>}
      <button className="primary" disabled={busy}>
        {busy ? "Verifying…" : "Verify"}
      </button>
      <button type="button" className="link-button" onClick={() => void sb.auth.signOut()}>
        Use a different account
      </button>
    </form>
  );
}

export function ResetPassword({
  cfg,
  onDone,
  invite = false,
}: {
  cfg: AuthConfig;
  onDone: () => void;
  invite?: boolean;
}) {
  const sb = supabaseFor(cfg);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="auth-inner"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        setError("");
        if (f.password !== f.confirm) return setError("The passwords do not match.");
        setBusy(true);
        try {
          const { error } = await sb.auth.updateUser({ password: f.password });
          if (error) throw error;
          onDone();
        } catch (err) {
          setError(friendly(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <span className="eyebrow">{invite ? "WELCOME TO KIRANA QUICK" : "CHOOSE A NEW PASSWORD"}</span>
      <h2>
        <KeyRound size={22} /> {invite ? "Create your admin password" : "Set a new password"}
      </h2>
      {invite && (
        <p className="muted">
          Your email is confirmed. Choose a password to finish setting up your
          console account. You will use it with this email to sign in.
        </p>
      )}
      <PasswordFields min={cfg.passwordMinLength} />
      {error && <div className="error">{error}</div>}
      <button className="primary" disabled={busy}>
        {busy ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}

function PasswordFields({ min }: { min: number }) {
  return (
    <>
      <label>
        New password ({min}+ characters, upper & lower case and a number)
        <input name="password" type="password" minLength={min} required autoComplete="new-password" />
      </label>
      <label>
        Confirm new password
        <input name="confirm" type="password" minLength={min} required autoComplete="new-password" />
      </label>
    </>
  );
}

/** Settings → Authentication: change password and manage the authenticator. */
export function AccountSecurity({
  cfg,
  email,
  onSignedOutEverywhere,
}: {
  cfg: AuthConfig;
  email?: string;
  onSignedOutEverywhere: () => void;
}) {
  const sb = supabaseFor(cfg);
  const [factors, setFactors] = useState<{ id: string; friendly_name?: string; status: string }[]>([]);
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const refresh = async () => {
    const { data } = await sb.auth.mfa.listFactors();
    setFactors((data?.all ?? []).filter((f) => f.factor_type === "totp"));
  };
  useEffect(() => {
    void refresh();
  }, []);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };
  const verified = factors.filter((f) => f.status === "verified");
  return (
    <div className="settings-form">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
          void run(async () => {
            if (f.password !== f.confirm) throw Error("The new passwords do not match.");
            // Re-verify the current password before changing it.
            const check = await sb.auth.signInWithPassword({ email: email ?? "", password: f.current });
            if (check.error) throw Error("Your current password is incorrect.");
            const { error } = await sb.auth.updateUser({ password: f.password });
            if (error) throw error;
            form.reset();
            setNotice("Password changed. Other devices are signed out.");
            await sb.auth.signOut({ scope: "others" });
          });
        }}
      >
        <h4>Change password</h4>
        <label>
          Current password
          <input name="current" type="password" required autoComplete="current-password" />
        </label>
        <PasswordFields min={cfg.passwordMinLength} />
        <button className="secondary" disabled={busy}>
          Change password
        </button>
      </form>
      <hr />
      <h4>
        <ShieldCheck size={18} /> Two-step sign-in (authenticator app)
        {cfg.adminRequiresMfa && <span className="muted"> · required for this console</span>}
      </h4>
      {verified.length ? (
        <>
          <p className="muted">Enabled. You will be asked for a 6-digit code at each sign-in.</p>
          {verified.map((f) => (
            <button
              key={f.id}
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  if (!confirm("Remove your authenticator? Sign-in will need only your password.")) return;
                  const { error } = await sb.auth.mfa.unenroll({ factorId: f.id });
                  if (error) throw error;
                  await sb.auth.refreshSession();
                  await refresh();
                  setNotice("Authenticator removed.");
                })
              }
            >
              Remove authenticator {f.friendly_name ? `(${f.friendly_name})` : ""}
            </button>
          ))}
        </>
      ) : enroll ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = String(new FormData(e.currentTarget).get("code") ?? "").trim();
            void run(async () => {
              const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: enroll.id, code });
              if (error) throw Error("That code is not valid. Try the current one.");
              setEnroll(null);
              await refresh();
              setNotice("Two-step sign-in is on.");
            });
          }}
        >
          <p>Scan this QR code with Google Authenticator, 1Password, Authy or Microsoft Authenticator:</p>
          <img src={enroll.qr} alt="Authenticator QR code" width={180} height={180} />
          <p className="muted">
            Or enter this key manually: <code>{enroll.secret}</code>
          </p>
          <label>
            6-digit code from the app
            <input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" />
          </label>
          <button className="primary" disabled={busy}>
            Verify and turn on
          </button>
        </form>
      ) : (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              // Clear abandoned, unverified enrolments first.
              for (const f of factors.filter((x) => x.status !== "verified"))
                await sb.auth.mfa.unenroll({ factorId: f.id });
              const { data, error } = await sb.auth.mfa.enroll({
                factorType: "totp",
                friendlyName: "Kirana Quick " + new Date().toISOString().slice(0, 10),
              });
              if (error) throw error;
              setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
            })
          }
        >
          Set up authenticator app
        </button>
      )}
      <hr />
      <button
        type="button"
        className="secondary"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await sb.auth.signOut({ scope: "global" });
            onSignedOutEverywhere();
          })
        }
      >
        Sign out of all devices
      </button>
      {error && <div className="error">{error}</div>}
      {notice && <div className="notice">{notice}</div>}
    </div>
  );
}
