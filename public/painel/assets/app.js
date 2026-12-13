// Painel do dono — ClipForge. Login Firebase (Google / e-mail), rotas por hash.
import { CONFIG } from '../config.js';
import { api, setTokenProvider } from './api.js';
import { $, el, errText, toast } from './ui.js';
import overview from './views/overview.js';
import grants from './views/grants.js';
import customers from './views/customers.js';
import plans from './views/plans.js';
import security from './views/security.js';
import releases from './views/releases.js';
import finance from './views/finance.js';
import audit from './views/audit.js';

const ROUTES = {
  'visao-geral': overview,
  cortesia: grants,
  clientes: customers,
  planos: plans,
  seguranca: security,
  versoes: releases,
  financeiro: finance,
  auditoria: audit,
};

let fb = null; // { auth, mod }
let user = null;
let cleanup = null;
const show = (id) => ['boot', 'login', 'denied', 'shell'].forEach((k) => { $(k).hidden = k !== id; });

// ------------------------------------------------------------ router
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [route, ...rest] = h.split('/');
  return { route: ROUTES[route] ? route : 'visao-geral', params: rest.map(decodeURIComponent) };
}

async function render() {
  if ($('shell').hidden) return;
  const { route, params } = parseHash();
  document.querySelectorAll('#nav a').forEach((a) => {
    if (a.dataset.route === route) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  // cada render ganha um contêiner novo: cargas atrasadas de uma tela antiga caem num nó desligado
  const view = el('div', { class: 'page' });
  $('view').replaceChildren(view);
  window.scrollTo(0, 0);
  const ctx = {
    params,
    go: (h) => { location.hash = h; },
    onCleanup: (fn) => { const prev = cleanup; cleanup = () => { prev && prev(); fn(); }; },
    refreshBadges,
  };
  try {
    await ROUTES[route](view, ctx);
  } catch (e) {
    console.error(e);
  }
  const active = document.querySelector('#nav a[aria-current="page"]');
  if (active && matchMedia('(max-width: 1023px)').matches) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
window.addEventListener('hashchange', render);

async function refreshBadges(stats) {
  try {
    const s = stats || (await api.stats());
    const n = (s.securityAlertsOpen || 0) + (s.legacyClaimsPending || 0) + (s.refunds?.manualReview || 0);
    const b = $('nav-sec-count');
    b.textContent = n > 99 ? '99+' : String(n);
    b.hidden = !n;
    b.setAttribute('aria-label', `${n} pendências`);
    return s;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ auth
async function enter(u) {
  user = u;
  // a API é quem decide se é o dono
  try {
    const s = await api.stats();
    $('who').textContent = u.email || u.uid;
    $('who').title = u.email || u.uid;
    show('shell');
    refreshBadges(s);
    if (!location.hash) history.replaceState(null, '', '#/visao-geral');
    render();
  } catch (e) {
    if (e.status === 403 || e.code === 'FORBIDDEN') {
      $('denied-who').textContent = u.email || u.uid;
      show('denied');
    } else {
      showLogin(e.code === 'NETWORK' ? `Sem conexão com a API (${CONFIG.apiBase}). ${errText(e)}` : errText(e));
    }
  }
}

function showLogin(msg) {
  show('login');
  const b = $('login-error');
  b.textContent = msg || '';
  b.hidden = !msg;
}

const FB_ERR = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/too-many-requests': 'Muitas tentativas. Tente de novo em alguns minutos.',
  'auth/popup-closed-by-user': '',
  'auth/cancelled-popup-request': '',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups para este site.',
  'auth/network-request-failed': 'Sem internet para falar com o Firebase.',
  'auth/unauthorized-domain': 'Este domínio não está autorizado no Firebase (Authentication › Settings › Authorized domains).',
};
const fbMsg = (e) => (e && e.code in FB_ERR ? FB_ERR[e.code] : (e && e.message) || 'Falha ao entrar.');

async function busyBtn(btnEl, fn) {
  btnEl.disabled = true;
  btnEl.setAttribute('aria-busy', 'true');
  const sp = el('span', { class: 'spin', 'aria-hidden': 'true' });
  btnEl.prepend(sp);
  try { await fn(); } finally { sp.remove(); btnEl.disabled = false; btnEl.removeAttribute('aria-busy'); }
}

async function initFirebase() {
  const [{ initializeApp }, mod] = await Promise.all([
    import(`${CONFIG.firebaseSdk}/firebase-app.js`),
    import(`${CONFIG.firebaseSdk}/firebase-auth.js`),
  ]);
  const app = initializeApp(CONFIG.firebase);
  const auth = mod.getAuth(app);
  auth.languageCode = 'pt';
  fb = { auth, mod };
  setTokenProvider(async () => (auth.currentUser ? auth.currentUser.getIdToken() : null));

  $('btn-google').addEventListener('click', (e) => busyBtn(e.currentTarget, async () => {
    try {
      const provider = new mod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await mod.signInWithPopup(auth, provider);
    } catch (err) {
      const m = fbMsg(err);
      if (m) showLogin(m);
    }
  }));
  $('form-email').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = $('login-email').value.trim();
    const pass = $('login-pass').value;
    if (!email || !pass) return showLogin('Preencha e-mail e senha.');
    busyBtn(e.target.querySelector('button[type=submit]'), async () => {
      try { await mod.signInWithEmailAndPassword(auth, email, pass); } catch (err) { showLogin(fbMsg(err)); }
    });
  });
  $('btn-reset').addEventListener('click', async () => {
    const email = $('login-email').value.trim();
    if (!email) return showLogin('Digite seu e-mail acima para receber o link de redefinição.');
    try {
      await mod.sendPasswordResetEmail(auth, email);
      showLogin('');
      toast('Se o e-mail existir, enviamos um link para redefinir a senha.');
    } catch (err) { showLogin(fbMsg(err)); }
  });
  const out = () => mod.signOut(auth);
  $('btn-out').addEventListener('click', out);
  $('btn-denied-out').addEventListener('click', out);

  mod.onAuthStateChanged(auth, (u) => {
    if (u) enter(u);
    else {
      user = null;
      if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
      $('view').replaceChildren();
      showLogin('');
    }
  });
}

initFirebase().catch((e) => {
  console.error(e);
  showLogin('Não foi possível carregar o login do Firebase. Verifique a conexão e recarregue a página.');
  $('btn-google').disabled = true;
});
