import { checkoutClient } from "./checkout";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { accessToken, supabase } from "./supabase";
const storage = {
  get: async (k: string) =>
    Platform.OS === "web"
      ? localStorage.getItem(k)
      : SecureStore.getItemAsync(k),
  set: async (k: string, v: string) => {
    if (Platform.OS === "web") localStorage.setItem(k, v);
    else await SecureStore.setItemAsync(k, v);
  },
  remove: async (k: string) => {
    if (Platform.OS === "web") localStorage.removeItem(k);
    else await SecureStore.deleteItemAsync(k);
  },
};
export const productionBuild =
  process.env.EXPO_PUBLIC_APP_ENV === "production" ||
  process.env.EXPO_PUBLIC_APP_ENV === "pilot";
const configuredEndpoint =
  process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:4100";
if (productionBuild && !/^https:\/\//.test(configuredEndpoint))
  throw Error("Production API must use HTTPS");
let token = "";
let endpoint = configuredEndpoint;
export const connection = () => endpoint;
export async function configureEndpoint(url: string) {
  if (productionBuild)
    throw Error("The production server address cannot be changed");
  if (!/^https?:\/\//.test(url)) throw Error("Use an http:// or https:// URL");
  const parsed = new URL(url);
  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/"
  )
    throw Error("Use only the server origin");
  if (endpoint !== parsed.origin) {
    token = "";
    await storage.remove("kq-token");
  }
  endpoint = parsed.origin;
  await storage.set("kq-endpoint", endpoint);
}
export async function restore() {
  endpoint = productionBuild
    ? configuredEndpoint
    : (await storage.get("kq-endpoint")) || endpoint;
  const sessionOrigin = await storage.get("kq-session-origin");
  token =
    sessionOrigin === endpoint ? (await storage.get("kq-token")) || "" : "";
  if (!token) await storage.remove("kq-token");
  return !!token;
}
export async function setSession(value: string) {
  token = value;
  await storage.set("kq-token", value);
  await storage.set("kq-session-origin", endpoint);
}
export async function logout() {
  try {
    await api("/auth/logout", "POST");
  } catch {
    // Always allow local sign-out, including when the API is offline.
  } finally {
    token = "";
    await storage.remove("kq-token");
    // Revoke the Supabase refresh token and clear the stored session.
    await supabase()?.auth.signOut({ scope: "local" }).catch(() => {});
  }
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api(
  path: string,
  method = "GET",
  body?: unknown,
  key?: string,
): Promise<any> {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  // Supabase mode: always send the current (auto-refreshed) access token.
  const bearer = supabase() ? await accessToken() : token;
  try {
    const r = await fetch(endpoint + "/api/v1" + path, {
      method,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok)
      throw new ApiError(j.error?.message || "Something went wrong", r.status);
    return j.data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw Error(
      "Cannot reach your Kirana Quick server. Check your internet connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }
}
export type Row = { id: string; [key: string]: any };
export const money = (n: number = 0) =>
  "₹" +
  ((Object.is(n, -0) ? 0 : n) / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
export const title = (s: string = "") =>
  s.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

// A rejected request can be retried with a new confirmed cart; uncertain outcomes keep the key.
export const { pendingCheckout, placeOrder, recoverOrder } = checkoutClient(
  storage,
  () => endpoint,
  (body, key) => api("/orders", "POST", body, key),
  (error) =>
    error instanceof ApiError && [400, 404, 409, 422].includes(error.status),
);
