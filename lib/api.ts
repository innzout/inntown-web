// Typed client for inntown-api. Set NEXT_PUBLIC_API_URL (default http://localhost:8090).

const rawApiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8090").trim().replace(/\/+$/, "");
// A bare host ("x.up.railway.app") would be fetched as a path on this site; assume https.
export const API_URL = /^https?:\/\//.test(rawApiUrl) ? rawApiUrl : `https://${rawApiUrl}`;

export type Role = "customer" | "hotel" | "partner" | "ops";
export type FoodType = "veg" | "nonveg";
export type OrderStatus = "placed" | "preparing" | "ready" | "picked" | "delivered" | "rejected" | "expired" | "cancelled";
export type PayMethod = "upi" | "card" | "cod";

export interface User { id: string; phone: string; role: Role; name: string; lang: "ta" | "en" }
export interface Hours { dow: number; is_open: boolean; opens: string; closes: string }
export interface Hotel {
  id: string; name: string; phone: string; address: string; area: string; lat: number; lng: number; fssai: string;
  food_type: "veg" | "nonveg" | "both"; prep_min: number; pack_fee: number; upi: string; photo_url: string;
  is_open: boolean; status: "pending" | "active" | "paused" | "suspended"; featured: boolean; rating: number; reviews: number;
  hours: Hours[]; accepting: boolean; why?: string;
  commission_free_until?: string; // owner and ops only: no commission on orders placed before this
  // InnZout checks the map pin before the hotel is listed. new_lat/new_lng: a moved pin waiting for the check.
  location_status: "pending" | "approved" | "rejected"; location_note?: string; new_lat?: number; new_lng?: number;
}
/** A hotel waiting in Ops' location queue (new hotel, or an approved one that moved its pin). */
export interface LocationCheck {
  id: string; name: string; phone: string; address: string; area: string; fssai: string; lat: number; lng: number;
  new_lat: number | null; new_lng: number | null; status: string; location_status: string; location_note: string; registered_at: string;
}
export interface Item { id: string; category_id: string; name: string; description: string; price: number; half_price: number; food_type: FoodType; photo_url: string; is_available: boolean; sort: number }
export interface Category { id: string; name: string; sort: number; items: Item[] }
export interface Line { item_id: string | null; name: string; food_type: FoodType; price: number; qty: number; half: boolean }
export interface Order {
  id: string; no: number; status: OrderStatus; hotel_id: string; hotel_name: string; hotel_phone?: string; hotel_area: string;
  customer_id: string; customer_name: string; customer_phone?: string; partner_id: string | null; partner_name: string; partner_phone?: string;
  items: Line[]; subtotal: number; pack_fee: number; delivery_fee: number; total: number; pay_method: PayMethod; pay_status: string;
  address: string; distance_km: number; note: string; prep_min: number; pickup_otp?: string; delivery_otp?: string;
  accept_by: string; placed_at: string; accepted_at: string | null; ready_at: string | null; picked_at: string | null; delivered_at: string | null;
  closed_reason: string; wrong_otp: number; rated: boolean; updated_at: string;
  commission_bps?: number; commission?: number; hotel_net?: number; // hotel and ops only
}
export interface Notice { id: number; icon: string; title: string; body: string; read: boolean; at: string }
export interface Review { id: string; order_no: number; customer: string; stars: number; text: string; reply: string; created_at: string }
/** The commission deal as it applies to this hotel today. */
/** Support contacts from GET /v1/app/config. Empty strings until the numbers are set on the server. */
export interface Support { phone: string; whatsapp: string; email: string }

export interface CommissionTerms { percent: number; free_days: number; free_until: string | null; free_now: boolean }
export interface Earnings {
  days: { date: string; sales: number; commission: number; net: number; orders: number }[];
  food: number; packaging: number; total: number; commission: number; net: number; orders: number;
  cod: number; online: number; refunded: number; top: { name: string; qty: number; sales: number }[]; terms: CommissionTerms;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

const TOKEN_KEY = "inntown.token";
const REFRESH_KEY = "inntown.refresh";
const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } };

/** The access token (15 minutes) and the refresh token that renews it (rotated on every renewal). */
export const tokenStore = {
  get: () => read(TOKEN_KEY),
  set: (t: string | null) => write(TOKEN_KEY, t),
  refresh: () => read(REFRESH_KEY),
  setSession: (access: string | null, refresh: string | null) => { write(TOKEN_KEY, access); write(REFRESH_KEY, refresh); },
};

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

let renewing: Promise<boolean> | null = null;

/**
 * Gets a new access token with the refresh token. One renewal at a time: parallel requests that all
 * hit an expired token share it (the server rotates the refresh token, so two renewals would race).
 * False when the session has ended (logged out elsewhere, blocked, or idle too long).
 */
export function renewSession(): Promise<boolean> {
  renewing ??= (async () => {
    const rt = tokenStore.refresh();
    if (!rt) return false;
    try {
      const res = await fetch(API_URL + "/v1/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: rt }) });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) tokenStore.setSession(null, null);
        return false;
      }
      const d = await res.json();
      tokenStore.setSession(d.token, d.refresh_token);
      return true;
    } catch {
      return false; // offline: keep the tokens and try again later
    } finally {
      renewing = null;
    }
  })();
  return renewing;
}

/** Ends the session on the server too (best effort: offline, it expires on its own). */
export async function endSession() {
  const rt = tokenStore.refresh();
  tokenStore.setSession(null, null);
  if (rt) await fetch(API_URL + "/v1/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: rt }) }).catch(() => {});
}

export async function api<T = unknown>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "offline", "Cannot reach InnTown. Check your internet connection.");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data?.error ?? {};
    if (res.status === 401 && !path.startsWith("/v1/auth/")) {
      // Expired access token: renew once and repeat the request; only a dead session signs out.
      if (!retried && (await renewSession())) return api<T>(method, path, body, true);
      // renewSession clears the refresh token only when the server ended the session. A network blip
      // during renewal keeps the hotel signed in; this request just fails with its own error.
      if (!tokenStore.refresh()) onUnauthorized?.();
    }
    throw new ApiError(res.status, e.code ?? "error", e.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const get = <T,>(p: string) => api<T>("GET", p);
export const post = <T,>(p: string, b: unknown = {}) => api<T>("POST", p, b);
export const patch = <T,>(p: string, b: unknown) => api<T>("PATCH", p, b);
export const put = <T,>(p: string, b: unknown) => api<T>("PUT", p, b);
export const del = <T,>(p: string) => api<T>("DELETE", p);

/**
 * Server-Sent Events stream. EventSource cannot set headers, so the token goes in the query.
 * The server ends the stream with `reauth` when the access token expires; the browser also gives up
 * on a 401. Either way: renew the token and reconnect, so live orders keep coming all day.
 * [onReconnect] runs after a reconnect so the page can fetch anything it missed meanwhile.
 */
const STREAM_RETRY_MS = 3_000;
const STREAM_RETRY_MAX_MS = 60_000;

export function stream(path: string, handlers: Record<string, (data: unknown) => void>, onReconnect?: () => void): () => void {
  let es: EventSource | null = null;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let first = true;
  let failures = 0; // in a row: the retry waits 3 s, 6 s, 12 s … up to a minute

  const connect = () => {
    if (stopped) return;
    const token = tokenStore.get();
    if (!token) return;
    es = new EventSource(`${API_URL}${path}?access_token=${encodeURIComponent(token)}`);
    es.addEventListener("open", () => { failures = 0; if (!first) onReconnect?.(); first = false; });
    for (const [type, fn] of Object.entries(handlers)) {
      es.addEventListener(type, (e) => {
        try { fn(JSON.parse((e as MessageEvent).data)); } catch { /* one bad event must not stop the stream */ }
      });
    }
    es.addEventListener("reauth", () => { void reconnect(0); });
    es.onerror = () => { if (es?.readyState === EventSource.CLOSED) void reconnect(Math.min(STREAM_RETRY_MAX_MS, STREAM_RETRY_MS * 2 ** failures++)); };
  };

  const reconnect = async (delay: number) => {
    es?.close();
    es = null;
    if (stopped) return;
    await renewSession();
    clearTimeout(timer);
    timer = setTimeout(connect, delay);
  };

  connect();
  return () => { stopped = true; clearTimeout(timer); es?.close(); };
}

export const auth = {
  send: (phone: string, role: Role) => post<{ sent: boolean; dev_code?: string }>("/v1/auth/otp/send", { phone, role }),
  verify: (phone: string, role: Role, code: string) => post<{ token: string; refresh_token: string; user: User }>("/v1/auth/otp/verify", { phone, role, code }),
};

// ---------------- InnZout staff (admin panel) ----------------

export type StaffRole = "super_admin" | "ops_manager" | "field_exec" | "support" | "finance";
export interface StaffZone { lat: number; lng: number; km: number; name: string }
export interface StaffMember {
  id: string; name: string; username: string; phone: string; role: StaffRole; role_label: string;
  zone?: StaffZone; active: boolean; must_change_password: boolean; last_login_at: string | null; created_at: string;
}
/** The signed-in staff member and what their role allows (the panel shows only that). */
export interface StaffMe extends StaffMember { permissions: string[] }
export interface StaffRoleInfo { role: StaffRole; label: string; permissions: string[] }
interface StaffSession { token: string; refresh_token: string; user: User; staff: StaffMe }

export const staffApi = {
  login: (username: string, password: string) => post<StaffSession>("/v1/auth/staff/login", { username, password }),
  me: () => get<StaffMe>("/v1/staff/me"),
  changePassword: (current: string, next: string) => post<StaffSession>("/v1/staff/password", { current, new: next }),
  list: () => get<{ items: StaffMember[]; roles: StaffRoleInfo[] }>("/v1/ops/staff"),
  create: (b: { name: string; username: string; phone: string; role: StaffRole; zone?: StaffZone }) =>
    post<{ member: StaffMember; temp_password: string }>("/v1/ops/staff", b),
  update: (id: string, b: { name?: string; role?: StaffRole; zone?: StaffZone }) => patch<StaffMember>(`/v1/ops/staff/${id}`, b),
  resetPassword: (id: string) => post<{ member: StaffMember; temp_password: string }>(`/v1/ops/staff/${id}/reset-password`),
  setActive: (id: string, active: boolean) => post<StaffMember>(`/v1/ops/staff/${id}/active`, { active }),
};

/** One line of a hotel's, partner's or pin's check history. */
export interface Visit { decision: "approved" | "rejected" | "note"; note: string; by: string; by_role: string; at: string }
export const visits = (entity: "hotel" | "partner" | "location", id: string) =>
  get<{ items: Visit[] }>(`/v1/ops/visits?entity=${entity}&id=${encodeURIComponent(id)}`);
