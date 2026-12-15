// Planos e preços: plans from GET /v1/plans (bundled snapshot only when the API is unreachable),
// the launch-offer notice + countdown, the 7-day guarantee, and the buy flow (login -> legal
// acceptance -> ClipForge Pay checkout). Nothing is ever marked as purchased here.
//
// Lifetime is sold only in an active window. Subscription plans appear only after their API rows
// have been activated; the payment integration must support recurring billing before that.
import { getPlans, startCheckout, checkoutMessage, recordLegalAcceptance } from './api.js';
import { currentUser } from './auth.js';
import { CONFIG } from './config.js';
import { $, $$, esc, brl, fmtDateTime, countdown, busy, icon } from './util.js';

const FALLBACK_END = '2027-01-11T02:59:59.000Z'; // 2027-01-10 23:59:59 -03:00; replaced by the API value
let PLANS = [];
let interval = 'month';
let checkoutReady = false;
let lifetimeId = null;
const returnToAndroid = new URLSearchParams(location.search).get('retorno') === 'android';

const grid = $('#plans');
const state = $('#plansState');
const tabs = $('#planTabs');

// show the countdown at once (no late block popping in), then trust the API
$$('[data-countdown]').forEach((el) => countdown(el, FALLBACK_END, () => offerEnded(null)));

function offerEnded(next) {
  const when = next && next.startsAt ? ` A próxima oferta do Lifetime abre em ${esc(fmtDateTime(next.startsAt))}.` : '';
  $$('[data-offer]').forEach((el) => {
    el.classList.add('offer--ended');
    const t = el.querySelector('[data-offer-text]');
    if (t) t.innerHTML = `<b>A janela de oferta do Lifetime terminou.</b> Licenças já compradas continuam válidas. Planos mensal e anual só aparecem quando a cobrança recorrente estiver disponível.${when}`;
  });
  $$('[data-lifetime-cta]').forEach((a) => { a.firstChild.textContent = 'Ver planos'; });
}

/** Snapshot mode: apply the API's own rule to the bundled windows. */
function snapshotOffer(d) {
  const now = Date.now();
  const wins = (d.offerWindows || []).map((w) => ({ ...w, s: Date.parse(w.startsAt), e: Date.parse(w.endsAt) }));
  const cur = wins.find((w) => w.s <= now && w.e > now) || null;
  const next = wins.filter((w) => w.s > now).sort((a, b) => a.s - b.s)[0] || null;
  const offer = { ...(d.offer || {}), active: !!cur, endsAt: cur ? cur.endsAt : null, current: cur, next };
  const plans = (d.plans || []).filter((p) => (cur ? p.type === 'lifetime' : p.type === 'subscription' && p.showWhenNoOffer));
  return { ...d, offer, plans };
}

const devs = (n) => `${n} ${n === 1 ? 'dispositivo' : 'dispositivos'}`;

function planCanBuy(p) {
  const price = p?.effectivePriceCents ?? p?.priceCents;
  return checkoutReady && p?.available !== false && p?.checkoutAvailable !== false && Number.isSafeInteger(price) && price > 0;
}

function syncPlanTabs() {
  if (!tabs) return;
  const valid = new Set(PLANS.filter(p => p.type === "subscription").map(p => p.interval));
  if (!valid.has(interval)) interval = valid.has("month") ? "month" : "year";
  $$("[data-interval]", tabs).forEach(b => {
    b.disabled = !valid.has(b.dataset.interval);
    b.setAttribute("aria-pressed", String(b.dataset.interval === interval && !b.disabled));
  });
  tabs.hidden = !valid.size;
}

function planCard(p, lifetimeOptions = []) {
  const purchasable = planCanBuy(p);
  const price = p.effectivePriceCents ?? p.priceCents;
  const isLifetime = p.type === 'lifetime';
  const per = Math.round(price / Math.max(1, p.maxDevices));
  const perLabel = p.interval === 'month' ? '/mês' : p.interval === 'year' ? '/ano' : '';
  const sub = isLifetime ? 'Pagamento único • Vitalício' : p.subtitle || (p.interval === 'year' ? 'Cobrança anual' : 'Cobrança mensal');
  let extra = '';
  if (isLifetime) extra = `<div class="plan__per">${p.maxDevices > 1 ? `${brl(per)} por dispositivo` : 'Para um aparelho'}</div>`;
  else if (p.interval === 'year') {
    const m = p.monthlyEquivalentCents ?? Math.floor(price / 12);
    const monthly = PLANS.find((x) => x.type === 'subscription' && x.interval === 'month' && x.maxDevices === p.maxDevices);
    const saved = monthly ? Math.max(0, (monthly.effectivePriceCents ?? monthly.priceCents) * 12 - price) : 0;
    extra = `<div class="plan__per">Equivale a <b>${brl(m)}/mês</b>${saved ? ` · economize <b>${brl(saved)}</b> frente a 12 mensalidades (${p.savingsPercent || 0}%)` : ''}</div>`;
  } else extra = `<div class="plan__per">${p.maxDevices > 1 ? `${brl(per)} por dispositivo ao mês` : 'Para um aparelho'}</div>`;
  const benefits = (p.benefits || []).map((b) => `<li>${icon('check')}<span>${esc(b)}</span></li>`).join('');
  const title = isLifetime ? 'Vitalício' : p.name;
  const picker = lifetimeOptions.length > 1 ? `<div class="plan__devices">
    <label for="lifetime-devices">Quantidade de aparelhos</label>
    <select id="lifetime-devices" data-lifetime-devices>${lifetimeOptions.map(x => `<option value="${esc(x.id)}"${x.id === p.id ? ' selected' : ''}>${esc(devs(x.maxDevices))}</option>`).join('')}</select>
  </div>` : '';
  return `<article class="plan${p.highlight ? ' plan--hl' : ''}" aria-labelledby="pl-${esc(p.id)}">
    ${p.highlight ? '<span class="plan__badge">Mais escolhido</span>' : '<span class="plan__badge plan__badge--ghost" aria-hidden="true">.</span>'}
    <h3 class="plan__name" id="pl-${esc(p.id)}">${esc(title)}</h3>
    ${picker}
    <div>
      ${p.promo ? `<div class="plan__old"><span class="sr-only">De </span>${brl(p.priceCents)}</div>` : ''}
      <div class="plan__price"><b>${brl(price)}</b>${perLabel ? `<small>${perLabel}</small>` : ''}</div>
      <div class="plan__sub">${esc(sub)}</div>
      ${extra}
    </div>
    <ul class="plan__list">${benefits}</ul>
    <p class="plan__g">${icon('shield')}<span>Garantia de 7 dias</span></p>
    <button class="btn ${p.highlight ? 'btn--primary' : 'btn--secondary'} btn--block" type="button" data-buy="${esc(p.id)}" aria-label="${purchasable ? 'Comprar' : 'Checkout indisponível'} ${esc(p.name)}" ${purchasable ? '' : 'disabled aria-disabled="true"'}>${purchasable ? 'Comprar plano' : 'Checkout indisponível'}</button>
  </article>`;
}

function renderGrid() {
  const subs = PLANS.some((p) => p.type === 'subscription');
  const list = subs ? PLANS.filter((p) => p.type === 'lifetime' || p.interval === interval) : PLANS;
  const variants = list.filter(p => p.type === 'lifetime').sort((a, b) => a.maxDevices - b.maxDevices);
  const selected = variants.find(p => p.id === lifetimeId) || variants[0];
  if (selected) lifetimeId = selected.id;
  let shown = false;
  grid.innerHTML = list.map(p => {
    if (p.type !== 'lifetime') return planCard(p);
    if (shown) return '';
    shown = true;
    return planCard(selected, variants);
  }).join('');
}

function setMode(lifetime) {
  $$('[data-mode-lifetime]').forEach((el) => { el.hidden = !lifetime; });
  $$('[data-mode-sub]').forEach((el) => { el.hidden = lifetime; });
}

async function load() {
  let d = await getPlans();
  checkoutReady = !d.snapshot && d.checkoutReady === true;
  if (d.snapshot) d = snapshotOffer(d);
  PLANS = (d.plans || []).filter((p) => p.currency === 'BRL' || !p.currency);
  const offer = d.offer || {};
  if (offer.active && offer.message) $$('[data-offer-text]').forEach((t) => { const [first, ...rest] = offer.message.split('. '); t.innerHTML = `<b>${esc(first)}.</b> ${esc(rest.join('. '))}`; });
  if (d.refundGuarantee && d.refundGuarantee.message) $$('[data-guarantee-text]').forEach((t) => { const m = d.refundGuarantee.message; const i = m.indexOf(':'); t.innerHTML = i > 0 ? `<b>${esc(m.slice(0, i + 1))}</b>${esc(m.slice(i + 1))}` : esc(m); });
  $$('[data-countdown]').forEach((el) => countdown(el, offer.active ? offer.endsAt : null, () => offerEnded(null)));
  if (!offer.active) offerEnded(offer.next);
  const subs = PLANS.some((p) => p.type === 'subscription');
  setMode(!subs);
  const requestedPlan = PLANS.find(p => p.id === new URLSearchParams(location.search).get('comprar'));
  if (requestedPlan?.type === 'subscription' && ['month','year'].includes(requestedPlan.interval)) interval = requestedPlan.interval;
  if (requestedPlan?.type === 'lifetime') lifetimeId = requestedPlan.id;
  syncPlanTabs();
  if (!PLANS.length) {
    grid.innerHTML = `<div class="alert alert--info">${icon('info')}<span>Nenhum plano disponível para compra neste momento. Consulte novamente em breve.</span></div>`;
    state.textContent = '';
    return;
  }
  renderGrid();
  state.textContent = !checkoutReady
    ? 'Os preços exibidos são a tabela publicada, mas o servidor de pagamento não está disponível. O checkout será liberado quando a confirmação de preços e a conexão do Stripe estiverem ativas.'
    : '';
  const want = new URLSearchParams(location.search).get('comprar');
  if (want && planCanBuy(PLANS.find(p => p.id === want))) openBuy(want);
}

if (tabs) {
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-interval]');
    if (!b || b.disabled || b.dataset.interval === interval) return;
    interval = b.dataset.interval;
    $$('[data-interval]', tabs).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderGrid();
  });
}

grid.addEventListener('change', (e) => {
  const select = e.target.closest('[data-lifetime-devices]');
  if (!select || !PLANS.some(p => p.type === 'lifetime' && p.id === select.value)) return;
  lifetimeId = select.value;
  renderGrid();
  grid.querySelector('[data-lifetime-devices]')?.focus({ preventScroll: true });
});

// ---------------------------------------------------------------- buy dialog
const dlg = $('#buyDlg');
let current = null;
let buyRequest = 0;
async function checkoutGoogleUser() {
  const user = await currentUser();
  const result = user && await user.getIdTokenResult();
  return result?.claims?.firebase?.sign_in_provider === 'google.com' ? user : null;
}

async function openBuy(planId) {
  if (!checkoutReady) return;
  const request = ++buyRequest;
  current = PLANS.find((p) => p.id === planId);
  if (!current || !dlg || !planCanBuy(current)) return;
  const price = current.effectivePriceCents ?? current.priceCents;
  const life = current.type === 'lifetime';
  $('#buyName').textContent = current.name;
  $('#buyPrice').textContent = brl(price) + (current.interval === 'month' ? ' por mês' : current.interval === 'year' ? ' por ano' : '');
  $('#buyDevices').textContent = devs(current.maxDevices);
  $('#buyType').textContent = life ? 'Pagamento único • Vitalício' : current.subtitle || 'Assinatura';
  $('#buyUpgrade').hidden = !life;
  $('#buyErr').hidden = true;
  $('#buyAccept').checked = false;
  $('#buyAcceptBox').classList.remove('is-invalid');
  const next = encodeURIComponent('/?comprar=' + encodeURIComponent(current.id) + (returnToAndroid ? '&retorno=android' : '') + '#planos');
  $('#buyLogin').href = `/entrar?next=${next}`;
  $('#buySignup').href = `/criar-conta?next=${next}`;
  $('#buyAuthed').hidden = true; $('#buyAnon').hidden = true; $('#buyChecking').hidden = false; $('#buyAnonClose').hidden = false;
  if (!dlg.open) dlg.showModal();
  let user = null;
  try { user = await checkoutGoogleUser(); } catch { /* firebase unreachable */ }
  if (request !== buyRequest || !dlg.open) return;
  $('#buyChecking').hidden = true;
  if (user) {
    $('#buyWho').textContent = user.email || user.displayName || 'sua conta';
    $('#buyAuthed').hidden = false;
    $('#buyAnonClose').hidden = true;
  } else {
    $('#buyAnon p').textContent = 'Para comprar, entre com a mesma conta Google que você usa no ClipForge.';
    $('#buyLogin').textContent = 'Entrar com Google';
    $('#buySignup').textContent = 'Criar conta com Google';
    $('#buyAnon').hidden = false;
  }
}

if (dlg) {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-buy]');
    if (b) openBuy(b.dataset.buy);
  });
  $$('[data-dlg-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('#buyGo').addEventListener('click', async () => {
    const ok = $('#buyAccept').checked;
    $('#buyAcceptBox').classList.toggle('is-invalid', !ok);
    const err = $('#buyErr');
    if (!ok) { err.hidden = false; $('#buyErrText').textContent = 'Para continuar, marque que leu e aceita os Termos de Uso, a Política de Privacidade e a Política de Reembolso.'; $('#buyAccept').focus(); return; }
    err.hidden = true;
    const btn = $('#buyGo');
    busy(btn, true, 'Abrindo o pagamento');
    try {
      const plan = current;
      const request = buyRequest;
      if (!await checkoutGoogleUser()) {
        busy(btn, false);
        if (plan && request === buyRequest && dlg.open) await openBuy(plan.id);
        return;
      }
      if (request !== buyRequest || !dlg.open) { busy(btn, false); return; }
      await recordLegalAcceptance('checkout');
      if (request !== buyRequest || !dlg.open) { busy(btn, false); return; }
      const { url } = await startCheckout(plan);
      $('#buyHandoff').hidden = false;
      const target = new URL(url);
      if (target.origin !== new URL(CONFIG.PAY_BASE).origin || !/^\/pay\/cs_[a-z0-9]+$/.test(target.pathname) || target.username || target.password) throw Error('Endereço do checkout não autorizado.');
      if (returnToAndroid) target.searchParams.set('retorno', 'android');
      location.assign(target.href);
    } catch (e) {
      busy(btn, false);
      err.hidden = false;
      $('#buyErrText').textContent = checkoutMessage(e);
    }
  });
  $('#buyAccept').addEventListener('change', (e) => { if (e.target.checked) { $('#buyAcceptBox').classList.remove('is-invalid'); $('#buyErr').hidden = true; } });
}

load();
