import { api } from '../api.js';
import {
  REASON_FIELD, brl, btn, card, countdownText, date, dt, el, emptyState, errorState, fromLocalInput, icon, moneyInput,
  openDialog, pageHead, parseMoney, pill, skeletonRows, table, toLocalInput, toast,
} from '../ui.js';

const MIN_OFFER_WINDOW_MS = 30 * 86400000;

export default async function plansView(root, ctx) {
  const plansBody = el('div', {}, skeletonRows(4));
  const winBody = el('div', {}, skeletonRows(3));
  const launchBody = el('div', {}, skeletonRows(3));
  const showInactive = el('input', { type: 'checkbox', checked: true });
  let plans = [];
  let timer = null;
  ctx.onCleanup(() => clearInterval(timer));

  root.append(
    pageHead('Planos e ofertas', 'Preços, número de dispositivos, janelas de venda do Lifetime e o lançamento da versão paga.'),
    card({ title: 'Planos', desc: 'Planos não são apagados: desative para tirar da vitrine.', actions: [
      el('label', { class: 'check small-t' }, showInactive, el('span', {}, 'Mostrar inativos')),
      btn('Novo plano', { kind: 'primary', onclick: () => editPlan(null) }),
    ] }, plansBody),
    card({ title: 'Janelas de oferta Lifetime', desc: 'O Lifetime só pode ser comprado dentro de uma janela ativa. Cada janela dura no mínimo 30 dias; o dono pode reagendar ou estender para qualquer duração maior, inclusive cinco meses.', flush: true, actions: btn('Nova janela', { kind: 'primary', onclick: () => editWindow(null) }) }, winBody),
    card({ title: 'Lançar versão paga' }, launchBody),
  );
  showInactive.addEventListener('change', renderPlans);

  // ------------------------------------------------------------ plans
  async function loadPlans() {
    try {
      plans = (await api.plans()).plans || [];
      renderPlans();
    } catch (e) {
      plansBody.replaceChildren(errorState(e, loadPlans));
    }
  }
  function renderPlans() {
    const rows = plans.filter((p) => showInactive.checked || p.active);
    if (!rows.length) return plansBody.replaceChildren(emptyState('Nenhum plano', 'Crie o primeiro plano.'));
    const groups = [['lifetime', 'Lifetime (pagamento único)'], ['subscription', 'Assinaturas']];
    plansBody.replaceChildren(...groups.map(([type, label]) => {
      const g = rows.filter((p) => (p.type || 'lifetime') === type);
      if (!g.length) return null;
      return el('div', { class: 'stack', style: { marginTop: type === 'subscription' ? '20px' : '0' } }, el('h3', { class: 'muted small-t', style: { fontWeight: '500' } }, label),
        el('div', { class: 'plans-grid' }, g.map(planCard)));
    }));
  }
  function planCard(p) {
    const promo = p.promo_price_cents != null && (!p.promo_ends_at || p.promo_ends_at > Date.now());
    return el('article', { class: `plan${p.highlight ? ' hl' : ''}${p.active ? '' : ' off'}` },
      el('div', { class: 'ph' }, el('b', {}, p.name), el('div', { class: 'row', style: { flexWrap: 'nowrap' } }, p.highlight ? pill('Destaque', 'solid') : null, p.active ? pill('Ativo', 'ok') : pill('Inativo'))),
      el('div', { class: 'price' }, brl(promo ? p.promo_price_cents : p.price_cents), p.type === 'subscription' ? el('small', {}, ' /mês') : null),
      promo ? el('span', { class: 'muted small-t' }, `de ${brl(p.price_cents)} · ${p.promo_label || 'promoção'}`) : null,
      el('div', { class: 'meta' },
        pill(`${p.max_devices} ${p.max_devices === 1 ? 'dispositivo' : 'dispositivos'}`),
        p.type === 'subscription' && p.show_when_no_offer ? pill('Aparece sem oferta', 'info') : null,
        el('span', { class: 'pill mono' }, p.id)),
      el('div', { class: 'foot' },
        btn('Editar', { onclick: () => editPlan(p) }),
        btn(p.active ? 'Desativar' : 'Ativar', { onclick: () => toggle(p) })));
  }
  async function toggle(p) {
    const ok = await openDialog({
      title: p.active ? 'Desativar plano' : 'Ativar plano', tone: p.active ? 'danger' : 'primary', confirm: p.active ? 'Desativar' : 'Ativar',
      desc: p.active ? `${p.name} sai da vitrine. Quem já comprou não é afetado.` : `${p.name} volta para a vitrine.`,
      fields: [REASON_FIELD],
      submit: async (v) => { await api.updatePlan(p.id, { active: !p.active, reason: v.reason }); toast(p.active ? 'Plano desativado.' : 'Plano ativado.'); },
    });
    if (ok) loadPlans();
  }
  async function editPlan(p) {
    const isNew = !p;
    const v0 = p ? {
      name: p.name, type: p.type || 'lifetime', price: moneyInput(p.price_cents), maxDevices: p.max_devices, subtitle: p.subtitle, description: p.description,
      benefits: (p.benefits || []).join('\n'), features: (p.features || []).join(', '), active: !!p.active, highlight: !!p.highlight, showWhenNoOffer: !!p.show_when_no_offer,
      promoPrice: moneyInput(p.promo_price_cents), promoLabel: p.promo_label, promoStartsAt: toLocalInput(p.promo_starts_at), promoEndsAt: toLocalInput(p.promo_ends_at), sort: p.sort,
    } : { type: 'lifetime', maxDevices: 1, active: false, features: 'lifetime', sort: 0 };
    const ok = await openDialog({
      title: isNew ? 'Novo plano' : `Editar ${p.name}`, wide: true, twoCols: true, confirm: isNew ? 'Criar plano' : 'Salvar', values: v0,
      desc: isNew ? 'Novo plano começa inativo, a não ser que você marque “Ativo”.' : 'Só os campos alterados são enviados.',
      fields: [
        isNew ? { name: 'id', label: 'ID', required: true, pattern: '[a-z0-9][a-z0-9_-]{0,63}', hint: 'Minúsculas, números, - e _. Ex.: lifetime-6', placeholder: 'lifetime-6' } : null,
        { name: 'name', label: 'Nome', required: true, maxLength: 80 },
        { name: 'type', label: 'Tipo', type: 'select', options: [['lifetime', 'Lifetime (pagamento único)'], ['subscription', 'Assinatura mensal']] },
        { name: 'price', label: 'Preço (R$)', type: 'money', required: true, placeholder: '29,90' },
        { name: 'maxDevices', label: 'Dispositivos', type: 'number', required: true, min: 1, max: 50 },
        { name: 'sort', label: 'Ordem na vitrine', type: 'number', step: 1 },
        { name: 'subtitle', label: 'Subtítulo', maxLength: 120, placeholder: 'Pagamento único • Vitalício' },
        { name: 'features', label: 'Recursos (flags)', hint: 'Separados por vírgula. Vão no passe offline.' },
        { name: 'description', label: 'Descrição', type: 'textarea', rows: 2, maxLength: 1000, full: true },
        { name: 'benefits', label: 'Benefícios', type: 'textarea', rows: 3, hint: 'Um por linha.', full: true },
        { name: 'promoPrice', label: 'Preço promocional (R$)', type: 'money' },
        { name: 'promoLabel', label: 'Rótulo da promoção', maxLength: 80 },
        { name: 'promoStartsAt', label: 'Promoção começa', type: 'datetime-local' },
        { name: 'promoEndsAt', label: 'Promoção termina', type: 'datetime-local' },
        { name: 'active', label: 'Ativo', type: 'checkbox', hint: 'Aparece na vitrine.', full: true },
        { name: 'highlight', label: 'Destaque (“mais escolhido”)', type: 'checkbox', full: true },
        { name: 'showWhenNoOffer', label: 'Mostrar fora das janelas Lifetime', type: 'checkbox', hint: 'Só assinaturas: aparece automaticamente quando nenhuma janela Lifetime está aberta, mesmo inativa.', full: true },
        { ...REASON_FIELD, full: true },
      ],
      submit: async (v) => {
        const price = parseMoney(v.price);
        if (Number.isNaN(price)) throw Object.assign(new Error('Preço inválido. Use o formato 29,90.'), { code: 'X' });
        const promo = v.promoPrice ? parseMoney(v.promoPrice) : null;
        if (Number.isNaN(promo)) throw Object.assign(new Error('Preço promocional inválido.'), { code: 'X' });
        const full = {
          name: v.name, type: v.type, interval: v.type === 'subscription' ? 'month' : null, priceCents: price, maxDevices: v.maxDevices,
          subtitle: v.subtitle || null, description: v.description || null,
          benefits: v.benefits ? v.benefits.split('\n').map((s) => s.trim()).filter(Boolean) : [],
          features: v.features ? v.features.split(',').map((s) => s.trim()).filter(Boolean) : [],
          active: v.active, highlight: v.highlight, showWhenNoOffer: v.showWhenNoOffer,
          promoPriceCents: promo, promoLabel: v.promoLabel || null, promoStartsAt: fromLocalInput(v.promoStartsAt), promoEndsAt: fromLocalInput(v.promoEndsAt),
          sort: v.sort ?? 0,
        };
        if (isNew) {
          await api.createPlan({ id: v.id, ...full, reason: v.reason });
          toast('Plano criado.');
          return;
        }
        // só o que mudou
        const before = {
          name: p.name, type: p.type, priceCents: p.price_cents, maxDevices: p.max_devices, subtitle: p.subtitle ?? null, description: p.description ?? null,
          benefits: p.benefits || [], features: p.features || [], active: !!p.active, highlight: !!p.highlight, showWhenNoOffer: !!p.show_when_no_offer,
          promoPriceCents: p.promo_price_cents ?? null, promoLabel: p.promo_label ?? null,
          promoStartsAt: p.promo_starts_at ? new Date(p.promo_starts_at).toISOString() : null, promoEndsAt: p.promo_ends_at ? new Date(p.promo_ends_at).toISOString() : null, sort: p.sort ?? 0,
        };
        const diff = {};
        for (const [k, val] of Object.entries(full)) {
          if (k === 'interval') continue;
          if (JSON.stringify(val) !== JSON.stringify(before[k])) diff[k] = val;
        }
        if (diff.type === 'subscription' || (full.type === 'subscription' && p.interval == null)) diff.interval = 'month';
        if (!Object.keys(diff).length) throw Object.assign(new Error('Nada foi alterado.'), { code: 'X' });
        await api.updatePlan(p.id, { ...diff, reason: v.reason });
        toast('Plano salvo.');
      },
    });
    if (ok) loadPlans();
  }

  // ------------------------------------------------------------ windows
  let windows = [];
  async function loadWindows() {
    try {
      const r = await api.offerWindows();
      windows = r.windows || [];
      renderWindows(r.offer);
    } catch (e) {
      winBody.replaceChildren(errorState(e, loadWindows));
    }
  }
  function winState(w) {
    const now = Date.now();
    const s = Date.parse(w.starts_at);
    const e = Date.parse(w.ends_at);
    if (!w.active) return pill('Desativada');
    if (now < s) return pill('Agendada', 'info');
    if (now > e) return pill('Encerrada');
    return pill('Aberta', 'ok');
  }
  function renderWindows(offer) {
    clearInterval(timer);
    const live = el('span', { class: 'num' });
    const target = offer?.active ? offer.endsAt : offer?.next?.startsAt;
    const tick = () => { live.textContent = target ? countdownText(target) : ''; };
    tick();
    if (target) timer = setInterval(tick, 1000);
    const banner = el('div', { style: { padding: '0 20px 14px' } }, el('div', { class: 'note icon' }, icon('info'),
      el('span', {}, offer?.active
        ? [el('strong', {}, 'Oferta aberta agora. '), 'Termina em ', el('em', {}, live), ` (${dt(offer.endsAt)}).`]
        : offer?.next ? [el('strong', {}, 'Oferta fechada. '), 'A próxima abre em ', el('em', {}, live), ` (${dt(offer.next.startsAt)}).`]
          : [el('strong', {}, 'Oferta fechada. '), 'Nenhuma janela futura: o Lifetime não aparece para compra (só assinaturas marcadas).'])));
    winBody.replaceChildren(banner, table([
      { label: 'Janela', cls: 'wrap', cell: (w) => el('span', {}, w.label || 'Sem rótulo', el('span', { class: 'sub mono' }, w.id)) },
      { label: 'Situação', cell: winState },
      { label: 'Início', cell: (w) => dt(w.starts_at) },
      { label: 'Fim', cell: (w) => dt(w.ends_at) },
      { label: 'Duração', r: true, cell: (w) => `${Math.round((Date.parse(w.ends_at) - Date.parse(w.starts_at)) / 86400000)} dias` },
      { label: '', cls: 'actions', cell: (w) => el('div', { class: 'row' }, btn('Editar', { onclick: () => editWindow(w) })) },
    ], windows, { empty: ['Nenhuma janela', 'Crie uma janela para abrir a venda do Lifetime.'] }));
  }
  async function editWindow(w) {
    const preview = el('div', { class: 'note', 'aria-live': 'polite' });
    let pt = null;
    const values = w ? { label: w.label, startsAt: toLocalInput(w.starts_at), endsAt: toLocalInput(w.ends_at), active: w.active } : (() => {
      const s = new Date(); s.setMinutes(0, 0, 0); s.setHours(s.getHours() + 1);
      const e = new Date(s); e.setDate(e.getDate() + 30); e.setHours(23, 59, 0, 0);
      return { startsAt: toLocalInput(s), endsAt: toLocalInput(e), active: true, label: '' };
    })();
    const updatePreview = (form) => {
      const f = form || preview.closest('form');
      if (!f) return;
      const s = Date.parse(f.elements.startsAt.value);
      const e = Date.parse(f.elements.endsAt.value);
      const lab = f.elements.label.value.trim() || 'Oferta Lifetime';
      if (!s || !e || e - s < MIN_OFFER_WINDOW_MS) { preview.replaceChildren(el('strong', {}, 'Duração inválida: '), 'a janela precisa durar no mínimo 30 dias.'); return; }
      const now = Date.now();
      const state = now < s ? ['Abre em ', countdownText(s)] : now < e ? ['Termina em ', countdownText(e)] : ['Esta janela já terminou', ''];
      preview.replaceChildren(el('strong', {}, `${lab} · prévia da contagem: `), state[0], el('em', { class: 'num' }, state[1]),
        el('br'), `${Math.round((e - s) / 86400000)} dias, de ${dt(s)} a ${dt(e)}.`);
    };
    const ok = await openDialog({
      title: w ? 'Editar janela' : 'Nova janela de oferta', confirm: w ? 'Salvar' : 'Criar janela', values,
      desc: 'Durante a janela, o Lifetime fica à venda com contagem regressiva no site e no app.',
      fields: [
        { name: 'label', label: 'Rótulo', maxLength: 80, placeholder: 'Ex.: Oferta de lançamento', oninput: (_, f) => updatePreview(f) },
        { name: 'startsAt', label: 'Início', type: 'datetime-local', required: true, oninput: (_, f) => updatePreview(f) },
        { name: 'endsAt', label: 'Fim', type: 'datetime-local', required: true, oninput: (_, f) => updatePreview(f) },
        { name: 'active', label: 'Ativa', type: 'checkbox', hint: 'Desmarque para cancelar sem apagar.' },
        { type: 'custom', render: () => preview },
        REASON_FIELD,
      ],
      submit: async (v) => {
        const body = { label: v.label || undefined, startsAt: fromLocalInput(v.startsAt), endsAt: fromLocalInput(v.endsAt), active: v.active, reason: v.reason };
        if (Date.parse(body.endsAt) - Date.parse(body.startsAt) < MIN_OFFER_WINDOW_MS) throw Object.assign(new Error('A janela precisa durar no mínimo 30 dias.'), { code: 'X' });
        if (w) await api.updateWindow(w.id, { ...body, label: v.label || null });
        else await api.createWindow(body);
        toast(w ? 'Janela salva.' : 'Janela criada.');
      },
    }).finally(() => clearInterval(pt));
    if (ok) loadWindows();
  }
  // a prévia nasce depois do diálogo abrir
  const mo = new MutationObserver(() => {
    const f = document.querySelector('dialog.modal form');
    const n = f && f.querySelector('.note[aria-live]');
    if (n && f.elements.startsAt && !n.dataset.bound) {
      n.dataset.bound = '1';
      const upd = () => f.elements.startsAt.dispatchEvent(new Event('input'));
      upd();
      const iv = setInterval(() => (document.body.contains(n) ? upd() : clearInterval(iv)), 1000);
    }
  });
  mo.observe(document.body, { childList: true });
  ctx.onCleanup(() => mo.disconnect());

  // ------------------------------------------------------------ launch
  async function loadLaunch() {
    try {
      const { config } = await api.config();
      renderLaunch(config || {});
    } catch (e) {
      launchBody.replaceChildren(errorState(e, loadLaunch));
    }
  }
  function renderLaunch(cfg) {
    const days = cfg.legacy_claim_days ?? 60;
    const at = cfg.paid_launch_at;
    const launched = at && Date.parse(at) <= Date.now();
    if (at) {
      const until = cfg.legacy_claim_until || new Date(Date.parse(at) + days * 86400000).toISOString();
      launchBody.replaceChildren(el('div', { class: 'stack' },
        el('div', { class: 'row' }, launched ? pill('Versão paga lançada', 'ok') : pill('Lançamento agendado', 'info')),
        el('dl', { class: 'kv' },
          el('dt', {}, launched ? 'Lançada em' : 'Lança em'), el('dd', {}, dt(at)),
          el('dt', {}, 'Usuários antigos'), el('dd', {}, `quem instalou antes de ${date(at)}`),
          el('dt', {}, 'Janela do legado'), el('dd', {}, `até ${dt(until)} (${days} dias)`)),
        el('p', { class: 'muted small-t' }, 'O lançamento não pode ser desfeito pelo painel. Para ajustes, fale com o suporte técnico (configuração paid_launch_at).')));
      return;
    }
    launchBody.replaceChildren(el('div', { class: 'stack' },
      el('div', { class: 'row' }, pill('Modo gratuito', 'info')),
      el('div', { class: 'note' },
        el('strong', {}, 'Hoje tudo roda em modo gratuito: '), 'qualquer conta usa o app sem licença. Ao lançar a versão paga:',
        el('ul', { style: { margin: '8px 0 0', paddingLeft: '18px' } },
          el('li', {}, 'Novas instalações precisam de licença (compra, cortesia ou assinatura).'),
          el('li', {}, ['Quem já usava antes do lançamento tem ', el('em', {}, `${days} dias`), ' para reivindicar a licença Legado gratuita (1 dispositivo), pelo botão “Sou usuário antigo” no app.']),
          el('li', {}, 'Sessões gratuitas abertas recebem o aviso no próximo contato e o app oferece reivindicar ou comprar.'),
          el('li', {}, 'Nenhuma instalação existente é apagada; depois da janela, o legado não pode mais ser pedido.'))),
      el('div', { class: 'row' }, btn('Lançar versão paga', { kind: 'danger', onclick: launch }))));
  }
  async function launch() {
    const ok = await openDialog({
      title: 'Lançar versão paga', tone: 'danger', confirm: 'Lançar agora', confirmText: 'LANÇAR',
      desc: 'Isto encerra o modo gratuito e abre a janela de 60 dias para usuários antigos. Não dá para desfazer pelo painel.',
      fields: [
        { name: 'at', label: 'Data do lançamento', type: 'datetime-local', hint: 'Vazio = agora. Uma data futura agenda o lançamento.' },
        REASON_FIELD,
      ],
      submit: async (v) => {
        const r = await api.launchPaid(fromLocalInput(v.at), v.reason);
        toast(`Versão paga lançada. Legado até ${date(r.legacyClaimUntil)}.`);
      },
    });
    if (ok) loadLaunch();
  }

  await Promise.all([loadPlans(), loadWindows(), loadLaunch()]);
}
