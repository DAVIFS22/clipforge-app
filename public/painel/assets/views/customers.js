import { api } from '../api.js';
import { KIND, SIGNALS, SOURCE, eventLabel, statusPill } from '../labels.js';
import {
  REASON_FIELD, brl, btn, busy, card, confirmAction, date, dt, el, errorState, initials, jsonBlock,
  openDialog, pageHead, pill, platformName, rel, skeletonRows, table, timeCell, toast,
} from '../ui.js';

export default async function customers(root, ctx) {
  if (ctx.params[0]) return detail(root, ctx, ctx.params[0]);
  return list(root, ctx);
}

// ------------------------------------------------------------ list
let lastQuery = '';
async function list(root, ctx) {
  const q = el('input', { class: 'input search grow', type: 'search', placeholder: 'E-mail, nome ou uid', 'aria-label': 'Buscar cliente', value: lastQuery, maxlength: '100' });
  const go = el('button', { class: 'btn small', type: 'submit' }, el('span', {}, 'Buscar'));
  const body = el('div', {}, skeletonRows(6));
  const form = el('form', { class: 'filters', role: 'search', style: { flex: '1 1 320px' } }, q, go);
  root.append(
    pageHead('Clientes', 'Busque uma conta para ver licenças, compras, aparelhos e sessões.'),
    card({ flush: true, title: 'Contas', desc: 'Mais recentes primeiro (até 100).', actions: form }, body),
  );
  let t = null;
  async function search() {
    lastQuery = q.value.trim();
    try {
      const r = await api.customers(lastQuery);
      body.replaceChildren(table([
        { label: 'Conta', cls: 'wrap', cell: (c) => el('span', {}, c.email || c.name || c.uid, el('span', { class: 'sub' }, c.email && c.name ? c.name : c.uid)) },
        { label: 'Situação', cell: (c) => el('span', { class: 'row' }, statusPill(c.status), c.legacy ? pill('Legado') : null) },
        { label: 'Licenças', r: true, cell: (c) => String(c.active_licenses ?? 0) },
        { label: 'Aparelhos', r: true, cell: (c) => String(c.devices ?? 0) },
        { label: 'Último login', cell: (c) => (c.last_login_at ? timeCell(c.last_login_at) : '—') },
        { label: 'Criada', cell: (c) => date(c.created_at) },
      ], r.customers, {
        empty: lastQuery ? ['Nenhuma conta encontrada', `Nada para “${lastQuery}”.`] : ['Nenhuma conta ainda', 'As contas aparecem depois do primeiro login no app ou no site.'],
        onRow: (c) => ctx.go(`#/clientes/${encodeURIComponent(c.uid)}`),
      }));
    } catch (e) {
      body.replaceChildren(errorState(e, search));
    }
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); busy(go, search); });
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 350); });
  ctx.onCleanup(() => clearTimeout(t));
  await search();
}

// ------------------------------------------------------------ detail
async function detail(root, ctx, uid) {
  const back = { href: '#/clientes', label: 'Clientes' };
  const holder = el('div', { class: 'page' }, pageHead('Carregando…', null, null, back), card({}, skeletonRows(5)));
  root.append(holder);
  let plans = [];
  api.plans().then((r) => { plans = r.plans || []; }).catch(() => {});

  async function load() {
    let d;
    try {
      d = await api.account(uid);
    } catch (e) {
      holder.replaceChildren(pageHead('Conta', null, null, back), card({}, errorState(e, load)));
      return;
    }
    render(d);
  }
  const reload = (ok) => { if (ok) load(); };

  function render(d) {
    const a = d.account;
    const blocked = a.status === 'blocked';
    const activeBan = (d.bans || []).some((b) => !b.lifted_at && (!b.expires_at || Number(b.expires_at) > Date.now()));
    const title = a.email || a.name || a.uid;
    holder.replaceChildren(
      pageHead(title, null, null, back),
      card({}, el('div', { class: 'who-card' },
        el('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(a.name || a.email)),
        el('div', { class: 'id' }, el('b', {}, a.name || a.email || 'Sem nome'), el('span', { class: 'mono' }, a.uid)),
        el('div', { class: 'row' }, statusPill(a.status), a.legacy ? pill('Legado') : null, activeBan ? pill('Suspensa', 'err') : null)),
        el('dl', { class: 'kv', style: { marginTop: '16px' } },
          el('dt', {}, 'E-mail'), el('dd', {}, a.email || '—'),
          el('dt', {}, 'Criada'), el('dd', {}, dt(a.created_at)),
          el('dt', {}, 'Último login'), el('dd', {}, a.last_login_at ? `${dt(a.last_login_at)} (${rel(a.last_login_at)})` : '—'),
          blocked && a.blocked_reason ? [el('dt', {}, 'Motivo do bloqueio'), el('dd', {}, a.blocked_reason)] : null),
        el('div', { class: 'row', style: { marginTop: '16px' } },
          btn('Dar licença', { kind: 'primary', onclick: () => grantLicense(a).then(reload) }),
          btn(blocked ? 'Desbloquear conta' : 'Bloquear conta', { kind: blocked ? '' : 'danger-text', onclick: () => block(a, !blocked).then(reload) }),
          activeBan ? btn('Desbanir', { onclick: () => unban(a).then(reload) }) : btn('Banir', { kind: 'danger-text', onclick: () => ban(a).then(reload) }))),
      licensesCard(d),
      devicesCard(d),
      sessionsCard(d),
      ordersCard(d),
      eventsCard(d),
      (d.legacyClaims || []).length || (d.bans || []).length || (d.securityReports || []).length ? extrasCard(d) : null,
    );
  }

  // licenses
  function licensesCard(d) {
    const rows = d.licenses || [];
    return card({ title: 'Licenças', flush: true, desc: d.effectiveLicenseId ? 'A marcada como “em uso” é a que vale agora.' : 'Nenhuma licença válida no momento.' }, table([
      { label: 'Plano', cls: 'wrap', cell: (l) => el('span', {}, l.plan_id, el('span', { class: 'sub mono' }, l.id)) },
      { label: 'Tipo', cell: (l) => el('span', {}, KIND[l.kind] || l.kind, el('span', { class: 'sub' }, SOURCE[l.source] || l.source)) },
      { label: 'Disp.', r: true, cell: (l) => String(l.max_devices) },
      { label: 'Situação', cell: (l) => el('span', { class: 'row' }, statusPill(l.status), l.id === d.effectiveLicenseId ? pill('Em uso', 'solid') : null) },
      { label: 'Validade', cell: (l) => (l.expires_at ? `${l.expires_at < Date.now() ? 'terminou' : 'até'} ${date(l.expires_at)}` : 'Para sempre') },
      { label: 'Criada', cell: (l) => date(l.created_at) },
      { label: '', cls: 'actions', cell: (l) => el('div', { class: 'row' },
        l.kind === 'temporary' && l.status === 'active' ? btn('Prorrogar', { onclick: () => extendLic(l).then(reload) }) : null,
        l.kind === 'temporary' && l.status === 'active' ? btn('Vitalícia', { onclick: () => lifetimeLic(l).then(reload) }) : null,
        btn('Trocar plano', { onclick: () => changePlan(l).then(reload) }),
        l.status === 'active'
          ? btn('Revogar', { kind: 'danger-text', onclick: () => confirmAction({ title: 'Revogar licença', tone: 'danger', confirm: 'Revogar', desc: `${l.plan_id} — se a conta ficar sem licença válida, as sessões são encerradas.`, call: (v) => api.revokeLicense(l.id, v.reason), success: 'Licença revogada.' }).then(reload) })
          : btn('Reativar', { onclick: () => confirmAction({ title: 'Reativar licença', confirm: 'Reativar', desc: l.plan_id, call: (v) => api.reactivateLicense(l.id, v.reason), success: 'Licença reativada.' }).then(reload) })) },
    ], rows, { empty: ['Sem licenças', 'Use “Dar licença” para conceder uma.'] }));
  }

  // devices
  function devicesCard(d) {
    const rows = d.devices || [];
    const online = rows.filter((x) => x.online).length;
    return card({ title: 'Dispositivos', flush: true, desc: `${rows.filter((x) => x.status === 'authorized').length} autorizados · ${online} online agora` }, table([
      { label: 'Aparelho', cls: 'wrap', cell: (x) => el('span', { class: 'row', style: { flexWrap: 'nowrap', alignItems: 'flex-start' } }, el('span', { class: `dot ${x.online ? 'on' : ''}`, style: { marginTop: '6px' }, title: x.online ? 'Online' : 'Offline' }),
        el('span', {}, x.name || platformName(x.platform), el('span', { class: 'sub' }, [platformName(x.platform), x.os, x.appVersion && `app ${x.appVersion}`].filter(Boolean).join(' · ')), el('span', { class: 'sub mono' }, x.id))) },
      { label: 'Situação', cell: (x) => (x.online ? el('span', { class: 'row' }, statusPill(x.status), pill('Online', 'ok')) : statusPill(x.status)) },
      { label: 'Visto', cell: (x) => timeCell(x.lastSeen) },
      { label: 'Primeiro uso', cell: (x) => date(x.firstSeen) },
      { label: '', cls: 'actions', cell: (x) => el('div', { class: 'row' },
        x.status === 'authorized' ? btn('Revogar', { onclick: () => revokeDevice(x, false).then(reload) }) : null,
        x.status !== 'blocked' ? btn('Bloquear', { kind: 'danger-text', onclick: () => revokeDevice(x, true).then(reload) }) : null,
        x.status === 'blocked' ? btn('Desbloquear', { onclick: () => confirmAction({ title: 'Desbloquear aparelho', confirm: 'Desbloquear', desc: 'O aparelho poderá ser autorizado de novo no próximo login (respeitando o limite).', call: (v) => api.unblockDevice(uid, x.id, v.reason), success: 'Aparelho desbloqueado.' }).then(reload) }) : null) },
    ], rows, { empty: ['Nenhum aparelho', 'Aparecem quando a pessoa entra no app.'] }));
  }
  function revokeDevice(x, block) {
    return confirmAction({
      title: block ? 'Bloquear aparelho' : 'Revogar aparelho', tone: 'danger', confirm: block ? 'Bloquear' : 'Revogar',
      desc: block ? `${x.name || x.id} sai na hora e não poderá mais ser autorizado nesta conta.` : `${x.name || x.id} sai na hora e libera a vaga. Pode voltar depois, se houver vaga.`,
      call: (v) => api.revokeDevice(uid, x.id, block, v.reason), success: block ? 'Aparelho bloqueado.' : 'Aparelho revogado.',
    });
  }

  // sessions
  function sessionsCard(d) {
    const rows = (d.sessions || []).slice(0, 30);
    const live = (s) => !s.revoked && Date.now() - s.last_heartbeat < 10 * 60_000;
    return card({ title: 'Sessões', flush: true, desc: 'As 30 mais recentes.' }, table([
      { label: 'Aparelho', cls: 'wrap', cell: (s) => el('span', {}, el('span', { class: 'mono' }, s.device_id), el('span', { class: 'sub' }, [s.user_agent, s.app_version && `app ${s.app_version}`].filter(Boolean).join(' · '))) },
      { label: 'Situação', cell: (s) => (s.revoked ? el('span', {}, pill('Encerrada'), el('span', { class: 'sub' }, s.revoked_reason || '')) : live(s) ? pill('Ativa', 'ok') : pill('Inativa')) },
      { label: 'Último sinal', cell: (s) => timeCell(s.last_heartbeat) },
      { label: 'Início', cell: (s) => dt(s.created_at) },
      { label: '', cls: 'actions', cell: (s) => (s.revoked ? null : btn('Encerrar', { kind: 'danger-text', onclick: () => confirmAction({ title: 'Encerrar sessão', tone: 'danger', confirm: 'Encerrar', desc: 'O app desse aparelho volta para o login no próximo contato com o servidor.', call: (v) => api.endSession(s.id, v.reason), success: 'Sessão encerrada.' }).then(reload) })) },
    ], rows, { empty: ['Nenhuma sessão', ''] }));
  }

  // orders
  function ordersCard(d) {
    return card({ title: 'Compras', flush: true }, table([
      { label: 'Pedido', cls: 'wrap', cell: (o) => el('span', {}, o.plan_id, el('span', { class: 'sub mono' }, o.order_id)) },
      { label: 'Tipo', cell: (o) => ({ new: 'Nova', upgrade: 'Upgrade', extra: 'Extra' })[o.kind] || o.kind },
      { label: 'Valor', r: true, cell: (o) => brl(o.amount_cents) },
      { label: 'Situação', cell: (o) => statusPill(o.status) },
      { label: 'Pago em', cell: (o) => (o.paid_at ? dt(o.paid_at) : '—') },
    ], d.orders || [], { empty: ['Nenhuma compra', ''] }));
  }

  // events (auth + security)
  function eventsCard(d) {
    const items = [
      ...(d.authEvents || []).map((e) => ({ ...e, kind: 'auth' })),
      ...(d.securityEvents || []).map((e) => ({ ...e, kind: 'sec' })),
    ].sort((x, y) => y.ts - x.ts).slice(0, 60);
    return card({ title: 'Eventos', flush: true, desc: 'Login, aparelhos e segurança. Toque para ver detalhes.' }, table([
      { label: 'Evento', cls: 'wrap', cell: (e) => el('span', {}, eventLabel(e.type), el('span', { class: 'sub mono' }, e.type)) },
      { label: 'Tipo', cell: (e) => (e.kind === 'sec' ? statusPill(e.severity) : pill('Conta')) },
      { label: 'Aparelho', cell: (e) => (e.device_id ? el('span', { class: 'mono' }, e.device_id) : '—') },
      { label: 'Quando', cell: (e) => timeCell(e.ts) },
    ], items, { empty: ['Sem eventos', ''], expand: (e) => jsonBlock(e.details ?? {}) }));
  }

  function extrasCard(d) {
    return card({ title: 'Legado, banimentos e anti-violação', flush: true },
      (d.legacyClaims || []).length ? table([
        { label: 'Reivindicação de legado', cls: 'wrap', cell: (c) => el('span', { class: 'mono' }, c.id) },
        { label: 'Situação', cell: (c) => statusPill(c.status) },
        { label: 'Quando', cell: (c) => date(c.created_at) },
      ], d.legacyClaims) : null,
      (d.bans || []).length ? table([
        { label: 'Suspensão', cls: 'wrap', cell: (b) => el('span', {}, b.reason, el('span', { class: 'sub' }, `${b.source === 'auto' ? 'automática antiga' : 'decisão administrativa'}${b.expires_at ? ` · até ${fmtDateTime(b.expires_at)}` : ''}`)) },
        { label: 'Situação', cell: (b) => (b.lifted_at ? pill('Encerrado') : b.expires_at && Number(b.expires_at) <= Date.now() ? pill('Expirado · atualizar no próximo login', 'warn') : pill('Ativo', 'err')) },
        { label: 'Recurso do titular', cls: 'wrap', cell: (b) => el('span', {}, b.appeal_text || 'Nenhum recurso recebido') },
        { label: 'Quando', cell: (b) => date(b.created_at) },
      ], d.bans) : null,
      (d.securityReports || []).length ? table([
        { label: 'Relatório', cls: 'wrap', cell: (r) => el('span', {}, (r.signals || []).map((s) => SIGNALS[s.type] || s.type).join(', ') || '—', el('span', { class: 'sub mono' }, r.id)) },
        { label: 'Classe', cell: (r) => statusPill(r.classification) },
        { label: 'Ação', cell: (r) => statusPill(r.action) },
        { label: 'Quando', cell: (r) => date(r.ts) },
      ], d.securityReports, { expand: (r) => jsonBlock({ signals: r.signals, evidence: r.evidence }) }) : null);
  }

  // ---- actions
  const planOptions = () => {
    const eligible = plans.filter((p) => p.type !== 'subscription');
    return eligible.length ? eligible.map((p) => [p.id, `${p.name} (${p.max_devices} disp.)`]) : [['lifetime-1', 'lifetime-1']];
  };
  function grantLicense(a) {
    return openDialog({
      title: 'Dar licença', desc: `Para ${a.email || a.uid}. Para cortesias por e-mail (inclusive quem ainda não tem conta), use Licenças de cortesia.`, confirm: 'Dar licença',
      values: { kind: 'lifetime' },
      fields: [
        { name: 'planId', label: 'Plano', type: 'select', required: true, options: planOptions() },
        { name: 'kind', label: 'Tipo de licença', type: 'select', required: true, options: [['lifetime', 'Vitalícia'], ['temporary', 'Temporária']] },
        { name: 'days', label: 'Duração em dias (somente temporária)', type: 'number', min: 1, max: 3650, hint: 'Para vitalícia, deixe vazio.' },
        { name: 'maxDevices', label: 'Dispositivos', type: 'number', min: 1, max: 50, hint: 'Vazio = o do plano.' },
        REASON_FIELD,
      ],
      submit: async (v) => {
        if (v.kind === 'temporary' && !(Number(v.days) >= 1 && Number(v.days) <= 3650)) throw Object.assign(new Error('Informe uma duração de 1 a 3650 dias para a licença temporária.'), { code: 'X' });
        await api.grantLicense({ uid, planId: v.planId, kind: v.kind, ...(v.kind === 'temporary' ? { days: Number(v.days) } : {}), ...(v.maxDevices ? { maxDevices: v.maxDevices } : {}), reason: v.reason });
        toast('Licença concedida.');
      },
    });
  }
  function changePlan(l) {
    return openDialog({
      title: 'Trocar plano', desc: 'Muda o plano e o nº de dispositivos. Uma licença vitalícia continua vitalícia.', confirm: 'Trocar plano',
      values: { planId: l.plan_id },
      fields: [
        { name: 'planId', label: 'Novo plano', type: 'select', required: true, options: planOptions() },
        { name: 'maxDevices', label: 'Dispositivos', type: 'number', min: 1, max: 50, hint: 'Vazio = o do plano.' },
        REASON_FIELD,
      ],
      submit: async (v) => { await api.changePlan(l.id, v.planId, v.maxDevices || undefined, v.reason); toast('Plano trocado.'); },
    });
  }
  function extendLic(l) {
    return openDialog({
      title: 'Prorrogar licença', desc: `Vale até ${date(l.expires_at)}.`, confirm: 'Prorrogar',
      fields: [{ name: 'days', label: 'Dias a mais', type: 'number', required: true, min: 1, max: 3650, value: 30 }, REASON_FIELD],
      submit: async (v) => { const r = await api.extendLicense(l.id, v.days, v.reason); toast(`Prorrogada até ${date(r.expiresAt)}.`); },
    });
  }
  function lifetimeLic(l) {
    return confirmAction({ title: 'Tornar vitalícia', desc: 'A licença deixa de ter data de fim.', confirm: 'Tornar vitalícia', call: (v) => api.convertLifetime(l.id, v.reason), success: 'Agora é vitalícia.' });
  }
  function block(a, blocked) {
    return confirmAction({
      title: blocked ? 'Bloquear conta' : 'Desbloquear conta', tone: blocked ? 'danger' : 'primary', confirm: blocked ? 'Bloquear' : 'Desbloquear',
      desc: blocked ? 'Encerra todas as sessões. A pessoa não consegue entrar até ser desbloqueada.' : 'A pessoa volta a poder entrar.',
      call: (v) => api.block(uid, blocked, v.reason), success: blocked ? 'Conta bloqueada.' : 'Conta desbloqueada.',
    });
  }
  function ban(a) {
    return openDialog({
      title: 'Suspender por 30 dias', tone: 'danger', confirm: 'Suspender', desc: 'Exige análise humana e um relatório forte do mesmo usuário. Bloqueia a conta, suspende licenças e encerra sessões por 30 dias; depois o acesso é restaurado automaticamente.',
      fields: [
        { name: 'deviceId', label: 'Aparelho', type: 'text', hint: 'Bloqueia também este aparelho.' },
        { name: 'reportId', label: 'Evidência (ID do relatório forte anti-violação)', type: 'text', required: true },
        REASON_FIELD,
      ],
      submit: async (v) => { await api.ban({ uid, ...(v.deviceId ? { deviceId: v.deviceId } : {}), reportId: v.reportId, reason: v.reason }); toast('Suspensão administrativa de 30 dias registrada.'); },
    });
  }
  function unban() {
    return confirmAction({ title: 'Encerrar suspensão', confirm: 'Encerrar suspensão', desc: 'Restaura as licenças e libera o aparelho para reativar.', call: (v) => api.unban(uid, v.reason), success: 'Suspensão removida.' });
  }

  await load();
}
