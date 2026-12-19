// Supabase Auth client for the customer app (Android + web).
//
// The API publishes `auth.url` and the PUBLIC publishable key at /api/v1/config,
// so nothing secret ships in the app. Sessions are kept in the platform's
// encrypted store (Android Keystore via expo-secure-store; chunked because
// SecureStore values are size-limited) or localStorage on web.
import "react-native-url-polyfill/auto";
import { AppState, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import {
  createClient,
  processLock,
  type SupabaseClient,
} from "@supabase/supabase-js";

export type PublicAuthConfig = {
  provider: "supabase";
  url: string;
  publishableKey: string;
  passwordMinLength?: number;
};

const CHUNK = 1800;
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");
const secureStorage = {
  async getItem(key: string) {
    const k = safeKey(key);
    const n = Number((await SecureStore.getItemAsync(k + ".n")) ?? 0);
    if (!n) return null;
    let out = "";
    for (let i = 0; i < n; i++) {
      const part = await SecureStore.getItemAsync(`${k}.${i}`);
      if (part == null) return null;
      out += part;
    }
    return out;
  },
  async setItem(key: string, value: string) {
    const k = safeKey(key);
    const old = Number((await SecureStore.getItemAsync(k + ".n")) ?? 0);
    const parts = Math.max(1, Math.ceil(value.length / CHUNK));
    for (let i = 0; i < parts; i++)
      await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(k + ".n", String(parts));
    for (let i = parts; i < old; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
  },
  async removeItem(key: string) {
    const k = safeKey(key);
    const n = Number((await SecureStore.getItemAsync(k + ".n")) ?? 0);
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
    await SecureStore.deleteItemAsync(k + ".n");
  },
};

let client: SupabaseClient | null = null;
let configuredUrl = "";
export function initSupabase(cfg: PublicAuthConfig): SupabaseClient {
  if (client && configuredUrl === cfg.url) return client;
  const web = Platform.OS === "web";
  client = createClient(cfg.url, cfg.publishableKey, {
    auth: {
      storage: web ? window.localStorage : secureStorage,
      storageKey: "kq-customer-auth",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: web, // web: confirmation / reset links
      flowType: web ? "pkce" : "implicit", // native: tokens arrive via deep link
      ...(web ? {} : { lock: processLock }),
    },
  });
  configuredUrl = cfg.url;
  if (!web)
    // Refresh tokens only while the app is in the foreground.
    AppState.addEventListener("change", (state) => {
      if (state === "active") client?.auth.startAutoRefresh();
      else client?.auth.stopAutoRefresh();
    });
  return client;
}
export const supabase = () => client;

/** A fresh access token (supabase-js refreshes it when close to expiry). */
export async function accessToken(): Promise<string> {
  if (!client) return "";
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? "";
}

/** Native deep link (<scheme>://auth#access_token=…&type=recovery). */
export async function handleAuthDeepLink(url: string): Promise<"recovery" | "signed-in" | null> {
  if (!client || !url.includes("access_token=")) return null;
  const params = new URLSearchParams(url.split("#")[1] ?? "");
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (!access_token || !refresh_token) return null;
  const { error } = await client.auth.setSession({ access_token, refresh_token });
  if (error) throw error;
  return params.get("type") === "recovery" ? "recovery" : "signed-in";
}

// Each build registers its own link scheme (app.json, app.config.js), so email
// links must use the scheme of the build that asked or they open another app.
const appScheme =
  process.env.EXPO_PUBLIC_APP_ENV === "production"
    ? "kiranaquick"
    : process.env.EXPO_PUBLIC_APP_ENV === "pilot"
      ? "kiranaquickpilot"
      : "kiranaquickdemo";

export const authRedirect = () =>
  Platform.OS === "web" ? window.location.origin + "/" : `${appScheme}://auth`;

export const passwordProblem = (p: string, min = 12) =>
  p.length < min
    ? `Use at least ${min} characters.`
    : !/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/[0-9]/.test(p)
      ? "Include upper and lower case letters and a number."
      : "";

export function friendlyAuthError(e: unknown) {
  const msg = (e as Error)?.message ?? "Something went wrong";
  if (/invalid login credentials/i.test(msg)) return "Incorrect email or password.";
  if (/email not confirmed/i.test(msg))
    return "Please confirm your email first. Check your inbox for the link.";
  if (/rate limit|too many|security purposes/i.test(msg))
    return "Too many attempts. Please wait a little and try again.";
  if (/weak|password should/i.test(msg))
    return "Choose a stronger password (12+ characters with upper and lower case letters and a number).";
  return msg;
}
