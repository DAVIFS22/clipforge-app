// Cliente da API admin (/v1/admin/*). O token é sempre o ID token Firebase do dono;
// a API confere OWNER_UIDS. Toda mutação manda `reason` (vai para audit_log).
import { CONFIG } from '../config.js';

let tokenProvider = async () => null;
export function setTokenProvider(fn) {
  tokenProvider = fn;
}

export class ApiError extends Error {
  constructor(status, code, message, data) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.data = data || {};
  }
}

const base = () => CONFIG.apiBase.replace(/\/+$/, '');

export async function request(path, { method = 'GET', body, query } = {}) {
  const token = await tokenProvider();
  if (!token) throw new ApiError(401, 'UNAUTHENTICATED');
  let url = `${base()}/v1/admin${path}`;
  if (query) {
    const q = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== ''));
    const s = q.toString();
    if (s) url += `?${s}`;
  }
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'NETWORK', `Verifique se ela está no ar em ${base()} e se este endereço está em CORS_ORIGINS.`);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.ok === false) {
    const { ok, code, message, ...rest } = json || {};
    throw new ApiError(res.status, code || (res.status === 404 ? 'NOT_FOUND' : `HTTP_${res.status}`), message || `Erro ${res.status}`, rest);
  }
  return json;
}

const get = (p, query) => request(p, { query });
const post = (p, body) => request(p, { method: 'POST', body });
const patch = (p, body) => request(p, { method: 'PATCH', body });
const enc = encodeURIComponent;

export const api = {
  stats: () => get('/stats'),
  config: () => get('/config'),
  setConfig: (key, value, reason) => patch('/config', { key, value, reason }),

  // Licenças de cortesia (por e-mail; aplicadas no 1º login se a conta ainda não existir)
  grants: (status) => get('/grants', { status }), // status: pending|applied|revoked|expired
  createGrant: (b) => post('/grants', b), // {email, kind:'lifetime'|'temporary', days?, maxDevices(1–10), planId?, note?, reason} → {grant}
  revokeGrant: (id, reason) => post(`/grants/${enc(id)}/revoke`, { reason }),
  // prorrogar / tornar vitalícia atuam na licença (só existe depois que a cortesia foi aplicada)
  extendLicense: (licenseId, days, reason) => post(`/licenses/${enc(licenseId)}/extend`, { days, reason }),
  convertLifetime: (licenseId, reason) => post(`/licenses/${enc(licenseId)}/convert-lifetime`, { reason }),

  // Clientes
  customers: (q) => get('/customers', { q }),
  account: (uid) => get(`/accounts/${enc(uid)}`),
  block: (uid, blocked, reason) => post(`/accounts/${enc(uid)}/block`, { blocked, reason }),
  revokeDevice: (uid, deviceId, block, reason) => post('/devices/revoke', { uid, deviceId, block, reason }),
  unblockDevice: (uid, deviceId, reason) => post('/devices/unblock', { uid, deviceId, reason }),
  endSession: (id, reason) => post(`/sessions/${enc(id)}/end`, { reason }),
  grantLicense: (b) => post('/licenses/grant', b), // {uid, planId, kind?:'lifetime'|'temporary', days?, maxDevices?, reason}
  revokeLicense: (id, reason) => post(`/licenses/${enc(id)}/revoke`, { reason }),
  reactivateLicense: (id, reason) => post(`/licenses/${enc(id)}/reactivate`, { reason }),
  changePlan: (id, planId, maxDevices, reason) => post(`/licenses/${enc(id)}/change-plan`, { planId, maxDevices, reason }),

  // Planos, ofertas, lançamento
  plans: () => get('/plans'),
  createPlan: (b) => post('/plans', b),
  updatePlan: (id, b) => patch(`/plans/${enc(id)}`, b),
  offerWindows: () => get('/offer-windows'),
  createWindow: (b) => post('/offer-windows', b),
  updateWindow: (id, b) => patch(`/offer-windows/${enc(id)}`, b),
  launchPaid: (at, reason) => post('/launch-paid', { at: at || undefined, reason }),

  // Segurança
  securityEvents: (all) => get('/security-events', { all: all ? 1 : null }),
  ackEvent: (id, reason) => post(`/security-events/${enc(id)}/ack`, { reason }),
  securityReports: (classification, uid) => get('/security-reports', { classification, uid }),
  bans: (all) => get('/bans', { all: all ? 1 : null }),
  ban: (b) => post('/bans', b), // {uid, deviceId?, reportId?, reason}
  unban: (uid, reason) => post(`/accounts/${enc(uid)}/unban`, { reason }),
  legacyClaims: (status) => get('/legacy-claims', { status }),
  reviewClaim: (id, decision, reason) => post(`/legacy-claims/${enc(id)}/review`, { decision, reason }),
  refunds: (status) => get('/refunds', { status }),
  approveRefund: (id, reason) => post(`/refunds/${enc(id)}/approve`, { reason }),
  rejectRefund: (id, reason) => post(`/refunds/${enc(id)}/reject`, { reason }),
  retryRefund: (id, reason) => post(`/refunds/${enc(id)}/retry`, { reason }),

  // Versões
  releases: () => get('/releases'),
  publishRelease: (b) => post('/releases', b),

  // Auditoria
  audit: () => get('/audit'),
};
