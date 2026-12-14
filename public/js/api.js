// ClipForge site <-> backend. Every authenticated call carries the Firebase ID token.
// The site never decides entitlement: licenses, prices and purchases always come from the API.
import { CONFIG } from './config.js';
import { idToken } from './auth.js';

export class ApiError extends Error {
  constructor(status, code, message, extra) { super(message || code); this.status = status; this.code = code; this.extra = extra || {}; }
}

async function call(base, path, { method = 'GET', body, auth = false, headers = {}, timeout = 12000 } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (auth) {
    const t = await idToken();
    if (!t) throw new ApiError(401, 'NOT_SIGNED_IN', 'Entre na sua conta para continuar.');
    h.Authorization = 'Bearer ' + t;
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
    res = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal, credentials: 'omit', cache: 'no-store' });
  } catch (e) {
    throw new ApiError(0, 'NETWORK', 'Não foi possível falar com o servidor. Confira a internet e tente de novo.');
  } finally { clearTimeout(timer); }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok || (data && data.ok === false)) {
    const { code = 'HTTP_' + res.status, message, ...extra } = data || {};
    throw new ApiError(res.status, code, message, extra);
  }
  return data;
}
const api = (path, opts) => call(CONFIG.API_BASE, path, opts);

// ---------------------------------------------------------------- public

/**
 * Plans from GET /v1/plans. When the API is unreachable, returns the bundled snapshot
 * (identical to the seeded plans) with `snapshot: true`, so the page can say so.
 */
export async function getPlans() {
  try {
    const d = await api('/v1/plans', { timeout: 6000 });
    return { ...d, snapshot: false };
  } catch (e) {
    const r = await fetch('/data/plans-fallback.json', { cache: 'no-store' });
    const d = await r.json();
    return { ...d, snapshot: true, error: e };
  }
}

export async function getReleases() {
  const d = await api('/v1/releases', { timeout: 6000 });
  return d.releases || [];
}

export async function getVersionManifest() {
  const r = await fetch(CONFIG.VERSION_URL + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('version.json ' + r.status);
  return r.json();
}

// ---------------------------------------------------------------- account (Firebase ID token)

export const cancelRenewal = () => api('/v1/me/subscription/cancel', { method: 'POST', auth: true, body: {} });
export const appealSuspension = (message) => api('/v1/security/appeal', { method: 'POST', auth: true, body: { message } });
export const getMe = () => api('/v1/me', { auth: true });
export const getPrivateDownloads = () => api('/v1/downloads', { auth: true });
export const createDownloadTicket = (platform) => api(`/v1/downloads/${encodeURIComponent(platform)}/ticket`, { method: 'POST', auth: true, body: {} });
export const getHistory = () => api('/v1/me/history', { auth: true });
export const removeDevice = (id) => api(`/v1/devices/${encodeURIComponent(id)}/remove`, { method: 'POST', auth: true, body: {} });
export const revokeSession = (id) => api(`/v1/sessions/${encodeURIComponent(id)}/revoke`, { method: 'POST', auth: true, body: {} });

/** Self-service refund inside the 7-day window (CDC art. 49). Idempotent on the server (one request per order). */
export const requestRefund = (orderId) => api(`/v1/purchases/${encodeURIComponent(orderId)}/refund`, { method: 'POST', auth: true, body: {} });

/**
 * Records that the signed-in user accepted the legal documents of version CONFIG.LEGAL_VERSION.
 * BACKEND GAP: the API has no endpoint for this yet. Expected contract:
 *   POST {API}/v1/me/legal-acceptance
 *   { "version": "2026-12-10", "documents": ["termos","privacidade","reembolso"], "context": "signup" | "checkout" }
 *   -> { ok: true, acceptedAt }  (stored on `accounts.legal_version`, `accounts.legal_accepted_at`)
 * Until it exists this call fails quietly; the acceptance is still required in the UI before signup/checkout.
 */
export async function recordLegalAcceptance(context) {
  try {
    await api('/v1/me/legal-acceptance', { method: 'POST', auth: true, body: { version: CONFIG.LEGAL_VERSION, documents: ['termos', 'privacidade', 'reembolso'], context } });
    return true;
  } catch { return false; }
}

// ---------------------------------------------------------------- checkout (ClipForge Pay)

const idemKey = (sku) => {
  const k = 'cf.idem.' + sku;
  try {
    const saved = JSON.parse(sessionStorage.getItem(k) || 'null');
    if (saved && Date.now() - saved.t < 10 * 60_000) return saved.v;
    const v = 'site_' + crypto.randomUUID().replace(/-/g, '');
    sessionStorage.setItem(k, JSON.stringify({ v, t: Date.now() }));
    return v;
  } catch { return 'site_' + crypto.randomUUID().replace(/-/g, ''); }
};

/**
 * Starts a purchase of `plan` (a PublicPlan from /v1/plans) and sends the browser to the hosted
 * ClipForge Pay checkout. Flow (workers/pay/src/routes/checkout.ts):
 *   POST {PAY_BASE}/checkout/api/sessions  Authorization: Bearer <Firebase ID token>
 *     headers: Idempotency-Key   body: { sku }   (the amount ALWAYS comes from the API quote)
 *   <- { ok, session: { id, url, ... }, order: { id, title, amountCents } }
 *   location = session.url   (https://pay.../pay/cs_...#t=cst_...)
 * The license is created only by the backend when the payment is confirmed (order.paid).
 */
export async function startCheckout(plan) {
  if (!plan || !plan.sku) throw new ApiError(400, 'BAD_PLAN', 'Plano inválido.');
  const d = await call(CONFIG.PAY_BASE, '/checkout/api/sessions', {
    method: 'POST', auth: true, body: { sku: plan.sku }, headers: { 'Idempotency-Key': idemKey(plan.sku) }, timeout: 20000,
  });
  const url = d && d.session && d.session.url;
  if (!url || !/^https?:\/\//.test(url)) throw new ApiError(502, 'NO_CHECKOUT_URL', 'O pagamento não abriu. Tente de novo.');
  return { url, order: d.order };
}

/** Human message for checkout / quote errors returned by pay or the API. */
export function checkoutMessage(e) {
  const map = {
    ALREADY_OWNED: 'Você já tem este plano ou um maior. Para mais aparelhos, escolha um plano com mais dispositivos: no upgrade você paga só a diferença.',
    OFFER_ENDED: 'A oferta de lançamento do Lifetime terminou. Atualize a página para ver os planos atuais.',
    PLAN_INACTIVE: 'Este plano não está mais à venda. Atualize a página.',
    PLAN_NOT_FOUND: 'Este plano não está mais à venda. Atualize a página.',
    ACCOUNT_BLOCKED: 'Sua conta está bloqueada para compras. Fale com o suporte.',
    NOT_SIGNED_IN: 'Entre na sua conta para comprar.',
    RATE_LIMITED: 'Muitas tentativas seguidas. Espere um minuto e tente de novo.',
    NETWORK: 'Não foi possível abrir o pagamento. Confira a internet e tente de novo.',
  };
  return map[e && e.code] || (e && e.message && e.status && e.status < 500 ? e.message : 'Não foi possível abrir o pagamento agora. Tente de novo em instantes.');
}

// ---------------------------------------------------------------- device login (/conectar)
// docs/APP-INTEGRATION-CONTRACT.md §1. The app shows a user code (e.g. "K7QM-2XPA") and opens
// /conectar?code=...; the signed-in user approves or denies it here. The app then gets its session
// by polling POST /v1/device-auth/token (DEVICE_LIMIT / "substituir" is handled inside the app).
export const normalizeUserCode = (s) => {
  const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return c.length > 4 ? c.slice(0, 4) + '-' + c.slice(4) : c;
};
/** GET /v1/device-auth/info?code= -> { device: { platform, deviceName, os, appVersion }, createdAt, expiresAt, status } (tolerant of flat fields). */
export const deviceAuthInfo = (userCode) => api(`/v1/device-auth/info?code=${encodeURIComponent(userCode)}`, { auth: true });
export const deviceAuthApprove = (userCode) => api('/v1/device-auth/approve', { method: 'POST', auth: true, body: { userCode } });
export const deviceAuthDeny = (userCode) => api('/v1/device-auth/deny', { method: 'POST', auth: true, body: { userCode } });
