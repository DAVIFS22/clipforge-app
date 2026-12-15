// /conectar?code=XXXX-XXXX — the app's device login (docs/APP-INTEGRATION-CONTRACT.md §1).
// Steps: code (if missing) -> sign in inline (Google) -> device info -> approve or deny.
// The site never creates the session itself: the app polls /v1/device-auth/token after approval.
import { currentUser, signInGoogle, signOut, authMessage, firebase } from './auth.js';
import { deviceAuthInfo, deviceAuthApprove, deviceAuthDeny, normalizeUserCode, recordLegalAcceptance, ApiError } from './api.js';
import { $, $$, busy, icon, fmtDateTime } from './util.js';

let pendingUid = null;
const legalKey = user => 'cf.deviceLegalPending.' + user.uid;
function legalPending(user) {
  if (pendingUid === user.uid) return true;
  try { return sessionStorage.getItem(legalKey(user)) === '1'; } catch { return false; }
}
function setLegalPending(user, pending) {
  pendingUid = pending ? user.uid : null;
  try {
    if (pending) sessionStorage.setItem(legalKey(user), '1');
    else sessionStorage.removeItem(legalKey(user));
  } catch { /* in-memory state still protects this page */ }
}

const STEPS = ['#cxLoading', '#cxCodeForm', '#cxLogin', '#cxLegal', '#cxConfirm', '#cxOk', '#cxDenied', '#cxLimit'];
const show = (id) => { STEPS.forEach((s) => { $(s).hidden = s !== id; }); if (id !== '#cxConfirm') err(''); };
const err = (msg) => { const b = $('#cxErr'); b.querySelector('span').textContent = msg || ''; b.hidden = !msg; };
const PLAT = { android: ['android', 'Android'], windows: ['windows', 'Windows'], linux: ['linux', 'Linux'], ios: ['apple', 'iPhone'], web: ['monitor', 'Navegador'] };

let code = normalizeUserCode(new URLSearchParams(location.search).get('code'));
const validCode = (c) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c);

function setCode(c) {
  code = c;
  $$('[data-code]').forEach((el) => { el.textContent = c; });
  const u = new URL(location.href); u.searchParams.set('code', c); history.replaceState(null, '', u);
  const here = encodeURIComponent(u.pathname + u.search);
  $$('[data-next-here]').forEach((a) => { a.href = a.getAttribute('href').split('?')[0] + '?next=' + here; });
}

/** Message for every error the device-auth endpoints may return. */
function codeMessage(e) {
  const c = e && e.code;
  if (c === 'GOOGLE_REQUIRED') return { kind: 'login', msg: 'Conectar o app exige login com Google. Entre com o Google para continuar.' };
  if (['CODE_EXPIRED', 'EXPIRED'].includes(c)) return { kind: 'code', msg: 'Este código expirou (vale por 10 minutos). No app, toque em Entrar de novo para gerar outro código.' };
  if (c === 'INVALID_CODE' || (e && e.status === 404)) return { kind: 'code', msg: 'Código não encontrado. Confira as letras e números que aparecem no app.' };
  if (['CODE_USED', 'CODE_ALREADY_USED', 'CODE_DENIED', 'ALREADY_USED'].includes(c) || (e && e.status === 410)) return { kind: 'code', msg: 'Este código já foi usado. No app, toque em Entrar de novo para gerar outro.' };
  if (c === 'DEVICE_LIMIT') return { kind: 'limit' };
  if (c === 'NO_LICENSE') return { kind: 'nolicense' };
  if (c === 'ACCOUNT_BLOCKED') return { kind: 'msg', msg: 'Esta conta está bloqueada. O motivo e como contestar foram enviados por e-mail. Fale com o suporte.' };
  if (c === 'DEVICE_BLOCKED') return { kind: 'msg', msg: 'Este aparelho está bloqueado na sua conta. Fale com o suporte.' };
  if (c === 'RATE_LIMITED') return { kind: 'msg', msg: 'Muitas tentativas seguidas. Espere um minuto e tente de novo.' };
  if (c === 'NOT_SIGNED_IN' || (e && e.status === 401)) return { kind: 'login' };
  return { kind: 'msg', msg: (e && e.status && e.status < 500 && e.message) || 'Não foi possível falar com o servidor agora. Confira a internet e tente de novo.' };
}

function handle(e, where) {
  const m = codeMessage(e);
  if (m.kind === 'limit') return show('#cxLimit');
  if (m.kind === 'nolicense') {
    $('#cxLimitTitle').textContent = 'Esta conta ainda não tem licença';
    $('#cxLimitText').textContent = 'Para usar o ClipForge neste aparelho, escolha um plano. Depois volte para o app e toque em Entrar de novo.';
    return show('#cxLimit');
  }
  if (m.kind === 'login') return show('#cxLogin');
  if (m.kind === 'code') { show('#cxCodeForm'); fieldErr(m.msg); $('#cxCode').value = code; $('#cxCode').focus(); return; }
  if (where === 'confirm') show('#cxConfirm');
  err(m.msg);
}

function fieldErr(msg) {
  const i = $('#cxCode'), e = $('#cxCode-err');
  i.setAttribute('aria-invalid', msg ? 'true' : 'false');
  if (msg) i.setAttribute('aria-errormessage', 'cxCode-err'); else i.removeAttribute('aria-errormessage');
  e.textContent = msg || ''; e.hidden = !msg;
}

async function loadDevice() {
  const user = await currentUser().catch(() => null);
  if (!user) return show('#cxLogin');
  const claims = await user.getIdTokenResult().then((x) => x.claims).catch(() => ({}));
  if (claims.firebase?.sign_in_provider !== 'google.com') {
    show('#cxLogin');
    return err('Conectar o app exige login com Google. Toque em “Entrar com o Google” ou troque de conta.');
  }
  if (legalPending(user)) return show('#cxLegal');
  $('#cxWho').textContent = user.email || user.displayName || 'sua conta';
  err('');
  let d;
  try { d = await deviceAuthInfo(code); } catch (e) { return handle(e, 'info'); }
  // workers/api/src/routes/device-auth.ts: flat { userCode, status, decidedByYou, platform, deviceName, os, appVersion, createdAt, expiresAt }
  const dev = d.device || d;
  const st = d.status;
  if (st === 'approved' && d.decidedByYou) return show('#cxOk');
  if (st === 'denied' && d.decidedByYou) return show('#cxDenied');
  if (st && st !== 'pending') return handle({ code: 'CODE_USED' });
  const [ic, pname] = PLAT[dev.platform] || ['devices', dev.platform || 'Aparelho'];
  $('#cxIc').innerHTML = icon(ic);
  $('#cxDevName').textContent = dev.deviceName || dev.name || pname;
  $('#cxDevMeta').textContent = [pname, dev.os, dev.appVersion && 'app ' + dev.appVersion].filter(Boolean).join(' · ');
  const at = d.createdAt || dev.createdAt;
  $('#cxWhen').textContent = at ? fmtDateTime(at) : 'agora';
  show('#cxConfirm');
  $('#cxApprove').focus({ preventScroll: true });
}

async function afterSignIn() {
  try { localStorage.setItem('cf.signedIn', '1'); } catch { /* ignore */ }
  await loadDevice();
}

// ---- code step
$('#cxCode').addEventListener('input', (e) => { const v = normalizeUserCode(e.target.value); if (v !== e.target.value) e.target.value = v; fieldErr(''); });
$('#cxCodeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const c = normalizeUserCode($('#cxCode').value);
  if (!validCode(c)) { fieldErr('Escreva o código de 8 letras e números que aparece no app, como ABCD-1234.'); $('#cxCode').focus(); return; }
  setCode(c);
  const btn = e.submitter || $('#cxCodeForm [type=submit]');
  busy(btn, true, 'Verificando');
  await loadDevice();
  busy(btn, false);
});

// ---- Google-only sign in for app device authorization
$('#cxGoogle').addEventListener('click', async () => {
  err('');
  const g = $('#cxGoogle');
  busy(g, true, 'Abrindo o Google');
  try {
    const cred = await signInGoogle();
    busy(g, false);
    const { m } = await firebase();
    const info = m.getAdditionalUserInfo ? m.getAdditionalUserInfo(cred) : null;
    if (info && info.isNewUser) {
      setLegalPending(cred.user, true);
      return show('#cxLegal');
    }
    await afterSignIn();
  } catch (x) {
    busy(g, false);
    if (x.code !== 'auth/popup-closed-by-user' && x.code !== 'auth/cancelled-popup-request') err(authMessage(x));
  }
});
$('#cxLegalGo').addEventListener('click', async () => {
  const box = $('#cxLegal [data-legal]');
  const ok = box.checked;
  $('#cxLegal [data-legal-box]').classList.toggle('is-invalid', !ok);
  $('#cxLegal [data-legal-err]').hidden = ok;
  if (!ok) return box.focus();
  const b = $('#cxLegalGo');
  busy(b, true, 'Salvando');
  err('');
  try {
    const user = await currentUser();
    if (!user) return show('#cxLogin');
    if (!await recordLegalAcceptance('signup')) {
      err('Não foi possível registrar o aceite. Confira a internet e tente de novo.');
      return;
    }
    setLegalPending(user, false);
    await afterSignIn();
  } catch (e) { err(authMessage(e)); }
  finally { busy(b, false); }
});

// ---- approve / deny
$('#cxApprove').addEventListener('click', async () => {
  const b = $('#cxApprove'); err('');
  busy(b, true, 'Conectando');
  try { await deviceAuthApprove(code); busy(b, false); show('#cxOk'); }
  catch (e) { busy(b, false); handle(e, 'confirm'); }
});
$('#cxDeny').addEventListener('click', async () => {
  const b = $('#cxDeny'); err('');
  busy(b, true, 'Recusando');
  try { await deviceAuthDeny(code); busy(b, false); show('#cxDenied'); }
  catch (e) { busy(b, false); handle(e, 'confirm'); }
});
$('#cxSwitch').addEventListener('click', async () => {
  try { localStorage.removeItem('cf.signedIn'); } catch { /* ignore */ }
  await signOut().catch(() => {});
  show('#cxLogin');
});

// ---- start
if (validCode(code)) { setCode(code); loadDevice(); }
else { show('#cxCodeForm'); if (code) $('#cxCode').value = code; }
