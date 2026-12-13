import { api } from '../api.js';
import { actionLabel, eventLabel } from '../labels.js';
import { brl, btn, busy, card, countdownParts, dt, el, emptyState, errorState, kpi, num, pageHead, rel, skeletonRows } from '../ui.js';

export default async function overview(root, ctx) {
  const kpis = el('div', { class: 'kpis', 'aria-busy': 'true' }, Array.from({ length: 10 }, () => el('div', { class: 'kpi' }, el('span', { class: 'sk w50' }), el('span', { class: 'sk' }))));
  const salesBody = el('div', {}, skeletonRows(4));
  const offerBody = el('div', {}, skeletonRows(3));
  const pendBody = el('div', {}, skeletonRows(3));
  const feedBody = el('div', {}, skeletonRows(6));
  const refresh = btn('Atualizar', { onclick: (e) => busy(e.currentTarget, load) });

  root.append(
    pageHead('Visão geral', 'Contas, licenças, vendas e o que precisa da sua atenção.', refresh),
    kpis,
    el('div', { class: 'cols side-r' },
      card({ title: 'Vendas por plano', desc: 'Pedidos pagos (antes de reembolsos).' }, salesBody),
      el('div', { class: 'stack' }, card({ title: 'Oferta Lifetime' }, offerBody), card({ title: 'Pendências' }, pendBody))),
    card({ title: 'Atividade recente', desc: 'Últimas ações no painel e alertas de segurança.', flush: true }, feedBody),
  );

  let timer = null;
  ctx.onCleanup(() => clearInterval(timer));

  async function load() {
    const [st, au, ev, pl] = await Promise.allSettled([api.stats(), api.audit(), api.securityEvents(false), api.plans()]);
    if (st.status === 'rejected') {
      kpis.removeAttribute('aria-busy');
      kpis.replaceChildren(el('div', { class: 'card', style: { gridColumn: '1 / -1' } }, errorState(st.reason, (e) => busy(e.currentTarget, load))));
      salesBody.replaceChildren(emptyState('Sem dados'));
      offerBody.replaceChildren(emptyState('Sem dados'));
      pendBody.replaceChildren(emptyState('Sem dados'));
    } else {
      const s = st.value;
      ctx.refreshBadges(s);
      const plansById = pl.status === 'fulfilled' ? Object.fromEntries(pl.value.plans.map((p) => [p.id, p.name])) : {};
      renderKpis(s);
      renderSales(s, plansById);
      renderOffer(s.offer);
      renderPending(s);
    }
    renderFeed(au.status === 'fulfilled' ? au.value.entries : null, ev.status === 'fulfilled' ? ev.value.events : null, au.status === 'rejected' ? au.reason : null);
  }

  function renderKpis(s) {
    const sold = (s.revenue?.byPlan || []).reduce((a, r) => a + (r.orders || 0), 0);
    const gross = s.revenue?.grossCents || 0;
    const refunded = s.revenue?.refundedCents || 0;
    const refundsOpen = (s.refunds?.manualReview || 0) + (s.refunds?.queuedRetry || 0);
    kpis.removeAttribute('aria-busy');
    kpis.replaceChildren(
      kpi('Contas', num(s.accounts), { sub: s.blockedAccounts ? `${num(s.blockedAccounts)} bloqueadas` : 'nenhuma bloqueada', href: '#/clientes' }),
      kpi('Compradores', num(s.buyers), { sub: 'com pedido pago' }),
      kpi('Licenças ativas', num(s.licenses?.active), { sub: `${num(s.licenses?.legacy)} de legado` }),
      kpi('Licenças revogadas', num(s.licenses?.revoked), { sub: `${num(s.licenses?.refunded)} reembolsadas` }),
      kpi('Planos vendidos', num(sold), { sub: `${(s.revenue?.byPlan || []).length} planos com venda` }),
      kpi('Receita bruta', brl(gross), { sub: `líquida ${brl(gross - refunded)}` }),
      kpi('Dispositivos', num(s.devicesRegistered), { sub: 'autorizados' }),
      kpi('Online agora', num(s.onlineSessions), { sub: 'sessões com heartbeat recente' }),
      kpi('Alertas de segurança', num(s.securityAlertsOpen), { sub: `${num(s.tamper?.activeBans)} suspensões ativas`, tone: s.securityAlertsOpen ? 'alert' : '', href: '#/seguranca' }),
      kpi('Reembolsos', brl(refunded), { sub: refundsOpen ? `${refundsOpen} aguardando você` : `${num(s.refunds?.selfServiceLast30d)} automáticos em 30 dias`, tone: refundsOpen ? 'attn' : '', href: refundsOpen ? '#/seguranca/reembolsos' : null }),
    );
  }

  function renderSales(s, names) {
    const rows = s.revenue?.byPlan || [];
    if (!rows.length) return salesBody.replaceChildren(emptyState('Nenhuma venda ainda', 'As vendas aparecem aqui assim que o primeiro pagamento for aprovado.'));
    const max = Math.max(...rows.map((r) => r.revenueCents || 0), 1);
    salesBody.replaceChildren(el('div', { class: 'bars' }, rows.map((r) =>
      el('div', { class: 'bar-row' },
        el('span', { class: 'lbl', title: r.planId }, names[r.planId] || r.planId),
        el('span', { class: 'track' }, el('span', { style: { width: `${Math.max(2, ((r.revenueCents || 0) / max) * 100)}%` } })),
        el('span', { class: 'val' }, brl(r.revenueCents), el('small', {}, `${num(r.orders)} ${r.orders === 1 ? 'pedido' : 'pedidos'}`))))));
  }

  function renderOffer(o) {
    clearInterval(timer);
    if (!o) return offerBody.replaceChildren(emptyState('Sem informação da oferta'));
    const target = o.active ? o.endsAt : o.next?.startsAt;
    const cd = el('div', { class: 'countdown', 'aria-live': 'off' });
    const tick = () => {
      if (!target) return;
      const p = countdownParts(target);
      cd.replaceChildren(...[[p.d, 'dias'], [p.h, 'horas'], [p.m, 'min'], [p.s, 'seg']].map(([v, l]) => el('div', {}, el('b', {}, String(v).padStart(2, '0')), el('small', {}, l))));
    };
    tick();
    if (target) timer = setInterval(tick, 1000);
    offerBody.replaceChildren(el('div', { class: 'offer' },
      el('div', { class: 'row' }, el('span', { class: `pill ${o.active ? 'ok' : ''}` }, o.active ? 'Aberta' : 'Fechada'), o.label || o.current?.label ? el('span', { class: 'muted small-t' }, o.label || o.current?.label) : null),
      target ? el('p', { class: 'muted small-t' }, o.active ? `Termina em ${dt(o.endsAt)}` : `Próxima janela abre em ${dt(o.next.startsAt)}`) : el('p', { class: 'muted small-t' }, 'Nenhuma janela futura agendada.'),
      target ? cd : null,
      el('a', { class: 'btn small', href: '#/planos', style: { justifySelf: 'start' } }, 'Gerenciar ofertas')));
  }

  function renderPending(s) {
    const items = [
      [s.securityAlertsOpen, 'alertas de segurança abertos', '#/seguranca'],
      [s.legacyClaimsPending, 'pedidos de legado para revisar', '#/seguranca/legado'],
      [s.refunds?.manualReview, 'reembolsos em revisão manual', '#/seguranca/reembolsos'],
      [s.refunds?.queuedRetry, 'reembolsos na fila de nova tentativa', '#/seguranca/reembolsos'],
      [s.tamper?.strongReports7d, 'violações fortes nos últimos 7 dias', '#/seguranca/antiviolacao'],
    ].filter(([n]) => n > 0);
    if (!items.length) return pendBody.replaceChildren(emptyState('Tudo em dia', 'Nenhum alerta, revisão ou reembolso pendente.'));
    pendBody.replaceChildren(el('ul', { class: 'feed' }, items.map(([n, t, href]) =>
      el('li', {}, el('span', { class: 'mark warn' }), el('span', { class: 't' }, el('b', { class: 'num' }, num(n)), ' ', t), el('a', { class: 'btn small', href }, 'Ver')))));
  }

  function renderFeed(entries, events, err) {
    if (!entries && !events) return feedBody.replaceChildren(errorState(err));
    const items = [
      ...(entries || []).slice(0, 12).map((e) => ({ ts: e.ts, mark: '', title: actionLabel(e.action), sub: [e.target_id, e.reason].filter(Boolean).join(' · ') })),
      ...(events || []).slice(0, 6).map((e) => ({ ts: e.ts, mark: e.severity === 'high' ? 'err' : 'warn', title: eventLabel(e.type), sub: [e.account_uid, e.device_id].filter(Boolean).join(' · ') || 'alerta de segurança' })),
    ].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)).slice(0, 14);
    if (!items.length) return feedBody.replaceChildren(emptyState('Sem atividade ainda', 'Ações do painel e alertas aparecem aqui.'));
    feedBody.replaceChildren(el('ul', { class: 'feed', style: { padding: '0 20px' } }, items.map((i) =>
      el('li', {}, el('span', { class: `mark ${i.mark}` }), el('span', { class: 't' }, el('b', {}, i.title), i.sub ? el('span', {}, i.sub) : null), el('time', { datetime: i.ts, title: dt(i.ts) }, rel(i.ts))))));
  }

  await load();
}
