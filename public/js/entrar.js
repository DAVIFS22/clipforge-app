// Entrar / Criar conta / Recuperar senha (Firebase Auth). Errors sit under their own field.
import { signInGoogle, signOut, resetPassword, authMessage, currentUser, firebase } from './auth.js';
import { recordLegalAcceptance } from './api.js';
import { $, $$, busy } from './util.js';

const root = $('[data-mode]');
const mode = root.dataset.mode;
const form = $('#authForm');

// only same-site paths may be used as the return address
const rawNext = new URLSearchParams(location.search).get('next') || '';
const next = /^\/(?!\/)[\w\-/?=&#.%]*$/.test(rawNext) ? rawNext : '/conta';
$$('[data-keep-next]').forEach((a) => { if (rawNext) a.href = a.getAttribute('href') + '?next=' + encodeURIComponent(next); });

const done = async (context) => {
  try { localStorage.setItem('cf.signedIn', '1'); } catch { /* ignore */ }
  if (context) await recordLegalAcceptance(context);
  location.replace(next);
};

// A Firebase session authenticated with email/password must not open the paid account flow.
if (mode !== 'reset') currentUser().then(async (u) => {
  if (!u) return;
  const result = await u.getIdTokenResult().catch(() => null);
  if (result?.claims?.firebase?.sign_in_provider === 'google.com') {
    if (!sessionStorage.getItem('cf.pendingLegal')) location.replace(next);
  } else {
    await signOut().catch(() => {});
    formError('Para continuar, entre com a conta Google vinculada ao ClipForge.');
  }
}).catch(() => {});

function fieldError(id, msg) {
  const input = $('#' + id), err = $('#' + id + '-err');
  if (!input || !err) return;
  input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  if (msg) input.setAttribute('aria-errormessage', id + '-err'); else input.removeAttribute('aria-errormessage');
  err.textContent = msg || ''; err.hidden = !msg;
}
function formError(msg) {
  const box = $('#formErr');
  if (!box) return;
  box.querySelector('span').textContent = msg || '';
  box.hidden = !msg;
}
function legalOk(scope = document) {
  const box = $('[data-legal]', scope);
  if (!box) return true;
  const ok = box.checked;
  $('[data-legal-box]', scope).classList.toggle('is-invalid', !ok);
  $('[data-legal-err]', scope).hidden = ok;
  if (!ok) box.focus();
  return ok;
}
$$('[data-legal]').forEach((c) => c.addEventListener('change', () => { if (c.checked) { c.closest('[data-legal-box]').classList.remove('is-invalid'); const e = c.closest('.form, form').querySelector('[data-legal-err]'); if (e) e.hidden = true; } }));

if (mode === 'reset' && form) form.addEventListener('submit', async (e) => {
  e.preventDefault(); formError('');
  const email = $('#email')?.value.trim() || '';
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  fieldError('email', valid ? '' : 'Escreva um e-mail válido, como nome@exemplo.com.');
  if (!valid) return;
  const btn = form.querySelector('[type="submit"]'); busy(btn, true, 'Enviando');
  try {
    await resetPassword(email);
    $('#formOk').hidden = false;
  } catch (err) { formError(authMessage(err)); }
  finally { busy(btn, false); }
});

// Google: on signup the checkbox comes first; on login a brand-new Google account must accept before continuing
const g = $('[data-google]');
if (g) g.addEventListener('click', async () => {
  formError('');
  if (mode === 'signup' && !legalOk($('#signupGoogle'))) return;
  busy(g, true, 'Abrindo o Google');
  try {
    const cred = await signInGoogle();
    const { m } = await firebase();
    const info = m.getAdditionalUserInfo(cred);
    if (mode === 'signup') return done('signup');
    if (info && info.isNewUser) {
      sessionStorage.setItem('cf.pendingLegal', '1');
      if (form) form.hidden = true;
      g.hidden = true; $('.divider')?.setAttribute('hidden', '');
      $('#newGoogle').hidden = false;
      busy(g, false);
      return;
    }
    await done();
  } catch (err) {
    busy(g, false);
    if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') formError(authMessage(err));
  }
});

const fin = $('[data-finish-google]');
if (fin) fin.addEventListener('click', async () => {
  const scope = $('#newGoogle');
  if (!legalOk(scope)) return;
  busy(fin, true, 'Concluindo');
  sessionStorage.removeItem('cf.pendingLegal');
  await done('signup');
});
