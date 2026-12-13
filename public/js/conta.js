// Minha conta: everything comes from GET /v1/me (Firebase ID token). The page never decides
// entitlement; after any action it reloads /v1/me and shows what the server says.
import { currentUser, signOut } from './auth.js';
import { appealSuspension, getMe, cancelRenewal, removeDevice, revokeSession, requestRefund, ApiError } from './api.js';
import { CONFIG } from './config.js';
import { $, $$, esc, brl, fmtDate, fmtDateTime, busy, icon } from './util.js';

const PLAT = { android: ['android', 'Android'], windows: ['windows', 'Windows'], linux: ['linux', 'Linux'], ios: ['apple', 'iPhone'], web: ['monitor', 'Web'] };
const LIC_STATUS = { active: ['ok', 'Ativa'], refunded: ['off', 'Reembolsada'], revoked: ['bad', 'Revogada'] };
const ORDER_STATUS = { paid: ['ok', 'Paga'], refunded: ['off', 'Reembolsada'], chargeback: ['bad', 'Contestada'], canceled: ['off', 'Cancelada'], pending: ['warn', 'Aguardando pagamento'] };
const REFUND_REQ = { requested: ['warn', 'Reembolso solicitado'], processing: ['warn', 'Reembolso em andamento'], completed: ['ok', 'Reembolso concluído'], manual_review: ['warn', 'Reembolso em análise'], failed: ['warn', 'Reembolso em nova tentativa'] };
const status = ([k, t]) => `<span class="status status--${k}">${esc(t)}</span>`;

let ME = null;
const results = new Map(); // orderId -> message from the last refund request (shown after reload)

async function load() {
  $('#acctError').hidden = true;
  let user;
  try { user = await currentUser(); } catch { return fail('Não foi possível verificar o login agora. Confira a internet e tente de novo.'); }
  if (!user) { location.replace('/entrar?next=' + encodeURIComponent('/conta')); return; }
  try { localStorage.setItem('cf.signedIn', '1'); } catch { /* ignore */ }
  $$('[data-account-link]').forEach((a) => { a.textContent = 'Minha conta'; a.href = '/conta'; });
  renderWho(user);
  try {
    ME = await getMe();
  } catch (e) {
    if (e.code === 'ACCOUNT_BLOCKED') $('#appealForm').hidden = false;
    if (e instanceof ApiError && e.status === 401) return fail('Sua sessão expirou. Saia e entre de novo.');
    return fail(e.message || 'Não foi possível carregar sua conta agora.');
  }
  render();
  $('#acctLoading').hidden = true;
  $('#acct').hidden = false;
}

function fail(msg) {
  $('#acctLoading').hidden = true;
  $('#acctErrorText').textContent = msg;
  $('#acctError').hidden = false;
}

function renderWho(u) {
  const name = u.displayName || (u.email || '').split('@')[0] || 'Minha conta';
  $('#who-h').textContent = name;
  $('#whoMail').textContent = u.email || '';
  const av = $('#whoAv');
  if (u.photoURL && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(u.photoURL)) av.innerHTML = `<img src="${esc(u.photoURL)}" alt="" width="52" height="52" referrerpolicy="no-referrer">`;
  else av.textContent = name.slice(0, 1).toUpperCase();
}

function render() {
  const lic = ME.license, plan = ME.plan;
  const devices = ME.devices || [];
  // ---- license
  if (lic) {
    const st = LIC_STATUS[lic.status] || ['off', lic.status];
    const kind = lic.kind === 'lifetime' ? 'Vitalício, pagamento único' : lic.kind === 'subscription' ? `Assinatura${lic.expiresAt ? ', válido até ' + fmtDate(lic.expiresAt) : ''}` : lic.kind;
    const src = { purchase: 'Compra', legacy: 'Usuário antigo (gratuito)', admin: 'Concedida pelo suporte', subscription: 'Assinatura' }[lic.source] || lic.source;
    $('#licBody').innerHTML = `<dl class="kv">
      <div><dt>Plano</dt><dd>${esc(lic.planName || (plan && plan.name) || lic.planId)}</dd></div>
      <div><dt>Situação</dt><dd>${status(st)}</dd></div>
      <div><dt>Tipo</dt><dd>${esc(kind)}</dd></div>
      <div><dt>Origem</dt><dd>${esc(src)}</dd></div>
      <div><dt>Dispositivos</dt><dd class="tnum">${devices.length} de ${lic.maxDevices}</dd></div>
      ${lic.createdAt ? `<div><dt>Desde</dt><dd>${esc(fmtDate(lic.createdAt))}</dd></div>` : ''}
    </dl>
    ${lic.status === 'active' && lic.kind === 'lifetime' && lic.maxDevices < 5 ? '<p class="muted mt-16">Precisa de mais aparelhos? <a class="link" href="/#planos">Escolha um plano maior</a> e pague só a diferença.</p>' : ''}`;
  } else {
    const legacy = ME.legacyClaimOpen ? `<div class="alert alert--info mt-16">${icon('info')}<span>Você usava o ClipForge antes da versão paga? Abra o app neste aparelho e peça o acesso gratuito para 1 dispositivo${ME.legacyClaimUntil ? ' até ' + esc(fmtDate(ME.legacyClaimUntil)) : ''}.</span></div>` : '';
    $('#licBody').innerHTML = `<p class="empty">Esta conta ainda não tem licença.</p><a class="btn btn--primary mt-8" href="/#planos">Ver planos Lifetime</a>${legacy}`;
  }
  if (ME.owner === true) {
    $('#licBody').insertAdjacentHTML('beforeend', '<a class="btn btn--secondary mt-8" href="/painel/">Painel do dono</a>');
  }
  const subscription = ME.subscription;
  if (subscription?.cancelAtPeriodEnd || subscription?.canCancel) {
    const controls = subscription.cancelAtPeriodEnd
      ? '<p>Renovação cancelada. Seu acesso continua até o fim do período pago.</p>'
      : '<button type="button" class="btn btn--secondary mt-8" data-cancel-renewal>Cancelar renovação</button>';
    $('#licBody').insertAdjacentHTML('beforeend', controls);
  }
  $('#devCount').textContent = lic ? `(${devices.length} de ${lic.maxDevices})` : devices.length ? `(${devices.length})` : '';

  // ---- devices
  $('#devList').innerHTML = devices.length ? devices.map((d) => {
    const [ic, pname] = PLAT[d.platform] || ['devices', d.platform || 'Aparelho'];
    const meta = [pname, d.os, d.appVersion && 'app ' + d.appVersion, d.lastSeen && 'visto em ' + fmtDateTime(d.lastSeen)].filter(Boolean).join(' · ');
    return `<li class="row"><span class="platform__ic">${icon(ic)}</span><div class="row__main"><b>${esc(d.name || pname)}</b><small>${esc(meta)}</small></div>
      ${d.online ? status(['ok', 'Online agora']) : status(['off', 'Offline'])}
      <div class="row__acts"><button class="btn btn--secondary btn--sm" type="button" data-remove="${esc(d.id)}" data-name="${esc(d.name || pname)}">Remover</button></div></li>`;
  }).join('') : '<li class="empty">Nenhum aparelho autorizado. Entre no app com esta conta para autorizar o primeiro.</li>';

  // ---- sessions
  const names = new Map(devices.map((d) => [d.id, d.name || (PLAT[d.platform] || [])[1]]));
  const ses = ME.sessions || [];
  $('#sesList').innerHTML = ses.length ? ses.map((s) => `<li class="row"><div class="row__main"><b>${esc(names.get(s.deviceId) || 'Aparelho')}</b><small>${esc([s.userAgent, 'última atividade ' + fmtDateTime(s.lastHeartbeat)].filter(Boolean).join(' · '))}</small></div>
      ${s.online ? status(['ok', 'Online']) : status(['off', 'Inativa'])}
      <div class="row__acts"><button class="btn btn--secondary btn--sm" type="button" data-revoke="${esc(s.id)}" data-name="${esc(names.get(s.deviceId) || 'este aparelho')}">Encerrar</button></div></li>`).join('')
    : '<li class="empty">Nenhuma sessão aberta no app.</li>';

  // ---- purchases + refund
  const pur = (ME.purchases && ME.purchases.items) || [];
  const planName = (id) => { const l = (ME.licenses || []).find((x) => x.planId === id); return (l && l.planName) || id; };
  const g = ME.purchases && ME.purchases.refundGuarantee;
  if (g && g.message) { const t = $('[data-guarantee-text]'); const i = g.message.indexOf(':'); t.innerHTML = i > 0 ? `<b>${esc(g.message.slice(0, i + 1))}</b>${esc(g.message.slice(i + 1))}` : esc(g.message); }
  $('#buyBody').innerHTML = pur.length ? pur.map((o) => {
    const st = ORDER_STATUS[o.status] || ['off', o.status];
    const r = o.refund || {};
    const deadline = r.deadline || (o.paidAt ? new Date(Date.parse(o.paidAt) + 7 * 86400000).toISOString() : null);
    let refundHtml = '';
    if (r.requestStatus) refundHtml = `<div>${status(REFUND_REQ[r.requestStatus] || ['warn', 'Reembolso solicitado'])}</div>`;
    else if (o.status === 'paid' && r.eligible) refundHtml = `<p class="purchase__deadline">Você pode pedir reembolso até <b>${esc(fmtDateTime(deadline))}</b>.</p>
        <div><button class="btn btn--danger btn--sm" type="button" data-refund="${esc(o.orderId)}">Cancelar e pedir reembolso</button></div>`;
    else if (o.status === 'paid') refundHtml = `<p class="purchase__deadline">O prazo de 7 dias para reembolso automático terminou${deadline ? ' em ' + esc(fmtDateTime(deadline)) : ''}. Precisa de ajuda? <a class="link" href="/reembolso#suporte">Fale com o suporte</a>.</p>`;
    const msg = results.get(o.orderId);
    return `<div class="purchase"><div class="purchase__top"><div><b>${esc(planName(o.planId))}</b>${o.kind === 'upgrade' ? ' <span class="tag tag--plat">UPGRADE</span>' : ''}<div class="muted">${esc(o.paidAt ? 'Pago em ' + fmtDateTime(o.paidAt) : 'Pedido ' + o.orderId)}</div></div>
      <div><span class="purchase__amt">${brl(o.amountCents)}</span> ${status(st)}</div></div>
      ${msg ? `<div class="alert alert--ok" role="status">${icon('check')}<span>${esc(msg)}</span></div>` : ''}${refundHtml}</div>`;
  }).join('') : '<p class="empty">Nenhuma compra nesta conta.</p>';

  // ---- legal acceptance (BACKEND GAP: needs account.legalVersion / legalAcceptedAt in /v1/me)
  const acc = ME.account || {};
  const ver = acc.legalVersion || acc.legal_version || null;
  const at = acc.legalAcceptedAt || acc.legal_accepted_at || null;
  $('#legalBody').innerHTML = `<div><dt>Versão aceita</dt><dd>${ver ? esc(ver) : 'Ainda não registrada'}</dd></div>
    <div><dt>Aceita em</dt><dd>${at ? esc(fmtDateTime(at)) : '—'}</dd></div>
    <div><dt>Versão atual</dt><dd>${esc(CONFIG.LEGAL_VERSION)}</dd></div>`;
}

// ---------------------------------------------------------------- confirm dialog
const dlg = $('#confirmDlg');
let action = null;
function confirmBox(title, html, goLabel, fn) {
  $('#cfTitle').textContent = title;
  $('#cfText').innerHTML = html;
  $('#cfGo').textContent = goLabel;
  $('#cfErr').hidden = true;
  action = fn;
  dlg.showModal();
}
$$('[data-dlg-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
$('#cfGo').addEventListener('click', async () => {
  const btn = $('#cfGo');
  busy(btn, true, 'Aguarde');
  try { await action(); dlg.close(); busy(btn, false); await reload(); }
  catch (e) { busy(btn, false); const box = $('#cfErr'); box.querySelector('span').textContent = errMsg(e); box.hidden = false; }
});

function errMsg(e) {
  if (e && e.code === 'REMOVAL_COOLDOWN') return `Você já trocou de aparelho ${e.extra.limit || 3} vezes nos últimos 30 dias. A próxima troca fica liberada em ${fmtDateTime(e.extra.nextAllowedAt)}.`;
  if (e && (e.code === 'WINDOW_EXPIRED' || e.code === 'REFUND_WINDOW_EXPIRED')) return 'O prazo de 7 dias para o reembolso automático terminou. Fale com o suporte.';
  if (e && (e.code === 'ALREADY_REQUESTED' || e.code === 'ALREADY_REFUNDED')) return 'O reembolso desta compra já foi pedido.';
  if (e && e.code === 'ORDER_NOT_FOUND') return 'Compra não encontrada nesta conta.';
  if (e && (e.code === 'NOT_PAID' || e.code === 'NOT_REFUNDABLE')) return 'Esta compra não está paga, então não há valor a devolver.';
  if (e && e.code === 'RATE_LIMITED') return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
  return (e && e.message) || 'Não foi possível concluir agora. Tente de novo.';
}

async function reload() {
  try { ME = await getMe(); render(); } catch (e) { /* keep the last view */ }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-cancel-renewal]')) {
    return confirmBox('Cancelar a renovação?', '<p>Você poderá usar o ClipForge até o fim do período pago.</p>', 'Cancelar renovação', cancelRenewal);
  }
  const rm = e.target.closest('[data-remove]');
  if (rm) return confirmBox('Remover este aparelho?', `<p><b>${esc(rm.dataset.name)}</b> sai da sua conta e libera uma vaga do plano. Se o app estiver aberto nele, ele pede login de novo. Essa troca conta no limite de trocas de 30 dias.</p>`, 'Remover aparelho', () => removeDevice(rm.dataset.remove));
  const rv = e.target.closest('[data-revoke]');
  if (rv) return confirmBox('Encerrar esta sessão?', `<p>O app em <b>${esc(rv.dataset.name)}</b> vai pedir login de novo. O aparelho continua autorizado.</p>`, 'Encerrar sessão', () => revokeSession(rv.dataset.revoke));
  const rf = e.target.closest('[data-refund]');
  if (rf) {
    const o = ((ME.purchases && ME.purchases.items) || []).find((x) => x.orderId === rf.dataset.refund);
    if (!o) return;
    const amount = brl(o.amountCents);
    const upgrade = o.kind === 'upgrade' ? '<p class="mt-8">Como esta compra foi um upgrade, sua conta volta para o plano anterior e os aparelhos a mais são removidos.</p>' : '';
    return confirmBox('Cancelar e pedir reembolso?', `
      <p>Sua licença será cancelada imediatamente e o valor de <b>${amount}</b> volta para:</p>
      <ul class="privacy__list mt-8"><li>${icon('check')}<span><b>PIX:</b> a conta que fez o pagamento.</span></li><li>${icon('check')}<span><b>Cartão:</b> o mesmo cartão, como estorno na fatura. Pode levar alguns dias para aparecer.</span></li></ul>
      ${upgrade}<p class="mt-8"><b>Esta ação não pode ser desfeita.</b></p>`, 'Cancelar e reembolsar', async () => {
      const r = await requestRefund(o.orderId);
      results.set(o.orderId, r.message || 'Reembolso solicitado. Sua licença foi cancelada.');
    });
  }
});

$('#appealForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button');
  submit.disabled = true;
  try {
    await appealSuspension(form.elements.message.value.trim());
    $('#appealResult').textContent = 'Seu recurso está registrado para revisão.';
  } catch (error) {
    $('#appealResult').textContent = error.message || 'Tente novamente.';
    submit.disabled = false;
  }
});

$('#signOut').addEventListener('click', async () => {
  try { localStorage.removeItem('cf.signedIn'); } catch { /* ignore */ }
  await signOut().catch(() => {});
  location.replace('/');
});
$('#acctRetry').addEventListener('click', () => { $('#acctLoading').hidden = false; load(); });

load();
