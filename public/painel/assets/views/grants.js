import { api } from '../api.js';
import { KIND, statusPill } from '../labels.js';
import { REASON_FIELD, btn, busy, card, confirmAction, date, el, errText, errorState, icon, openDialog, pageHead, skeletonRows, table, timeCell, toast } from '../ui.js';

const FILTERS = [['', 'Todas'], ['pending', 'Aguardando login'], ['applied', 'Aplicadas'], ['expired', 'Expiradas'], ['revoked', 'Revogadas']];

export default async function grants(root, ctx) {
  let filter = '';
  let all = [];
  const listBody = el('div', {}, skeletonRows(5));
  const seg = el('div', { class: 'seg', role: 'tablist', 'aria-label': 'Filtrar cortesias' });

  root.append(
    pageHead('Licenças de cortesia', 'Dê uma licença a qualquer pessoa pelo e-mail: vitalícia ou por alguns dias. Não conta como venda e não é reembolsável.'),
    el('div', { class: 'cols side-r' }, grantForm(), howItWorks()),
    card({ title: 'Cortesias dadas', flush: true, actions: seg }, listBody),
  );

  function renderSeg() {
    const counts = Object.fromEntries(FILTERS.map(([k]) => [k, k ? all.filter((g) => g.status === k).length : all.length]));
    seg.replaceChildren(...FILTERS.map(([k, label]) => el('button', {
      type: 'button', role: 'tab', 'aria-selected': String(filter === k),
      onclick: () => { filter = k; renderSeg(); renderList(); },
    }, label, el('span', { class: 'muted num' }, String(counts[k])))));
  }

  async function load() {
    try {
      all = (await api.grants()).grants || [];
      renderSeg();
      renderList();
    } catch (e) {
      listBody.replaceChildren(errorState(e, () => { listBody.replaceChildren(skeletonRows(5)); load(); }));
    }
  }

  function renderList() {
    const rows = filter ? all.filter((g) => g.status === filter) : all;
    listBody.replaceChildren(table([
      { label: 'Pessoa', cls: 'wrap', cell: (g) => el('span', {}, g.accountUid ? el('a', { href: `#/clientes/${encodeURIComponent(g.accountUid)}` }, g.email) : g.email, g.note ? el('span', { class: 'sub' }, g.note) : null) },
      { label: 'Tipo', cell: (g) => el('span', {}, KIND[g.kind] || g.kind, g.kind === 'temporary' && g.days ? el('span', { class: 'sub' }, `${g.days} dias`) : null) },
      { label: 'Disp.', r: true, cell: (g) => String(g.maxDevices ?? '—') },
      { label: 'Situação', cell: (g) => statusPill(g.status) },
      { label: 'Validade', cell: (g) => validity(g) },
      { label: 'Criada', cell: (g) => timeCell(g.createdAt) },
      { label: '', cls: 'actions', cell: (g) => actions(g) },
    ], rows, { empty: filter ? ['Nada neste filtro', ''] : ['Nenhuma cortesia ainda', 'Use o formulário acima para dar a primeira licença.'] }));
  }

  function validity(g) {
    if (g.status === 'revoked') return el('span', { class: 'muted' }, g.revokedAt ? `revogada em ${date(g.revokedAt)}` : 'revogada');
    if (g.kind === 'lifetime') return 'Para sempre';
    if (g.status === 'pending') return el('span', { class: 'muted' }, `${g.days} dias após o 1º login`);
    if (g.expiresAt) return el('span', {}, `${g.status === 'expired' ? 'terminou' : 'até'} ${date(g.expiresAt)}`);
    return '—';
  }

  function actions(g) {
    const canLicense = g.licenseId && g.kind === 'temporary' && g.status !== 'revoked';
    return el('div', { class: 'row' },
      canLicense ? btn('Prorrogar', { onclick: () => extend(g) }) : null,
      canLicense ? btn('Tornar vitalícia', { onclick: () => toLifetime(g) }) : null,
      g.status !== 'revoked' ? btn('Revogar', { kind: 'danger-text', onclick: () => revoke(g) }) : null);
  }

  async function extend(g) {
    const ok = await openDialog({
      title: 'Prorrogar cortesia', desc: `${g.email} — ${g.expiresAt ? `${g.status === 'expired' ? 'terminou' : 'vale até'} ${date(g.expiresAt)}` : ''}. Os dias somam a partir da data final (ou de hoje, se já terminou).`,
      confirm: 'Prorrogar',
      fields: [{ name: 'days', label: 'Dias a mais', type: 'number', required: true, min: 1, max: 3650, value: 30, inputmode: 'numeric' }, REASON_FIELD],
      submit: async (v) => { const r = await api.extendLicense(g.licenseId, v.days, v.reason); toast(`Prorrogada até ${date(r.expiresAt)}.`); },
    });
    if (ok) load();
  }
  async function toLifetime(g) {
    const ok = await confirmAction({
      title: 'Tornar vitalícia', desc: `A licença de ${g.email} deixa de ter data de fim.`, confirm: 'Tornar vitalícia',
      call: (v) => api.convertLifetime(g.licenseId, v.reason), success: 'Agora é vitalícia.',
    });
    if (ok) load();
  }
  async function revoke(g) {
    const ok = await confirmAction({
      title: 'Revogar cortesia', tone: 'danger', confirm: 'Revogar',
      desc: g.status === 'pending' ? `${g.email} ainda não entrou: a cortesia nunca será aplicada.` : `${g.email} perde esta licença na hora. Se não tiver outra, os aparelhos saem no próximo contato com o servidor.`,
      call: (v) => api.revokeGrant(g.id, v.reason), success: 'Cortesia revogada.',
    });
    if (ok) load();
  }

  // ------------------------------------------------------------ form
  function grantForm() {
    const email = el('input', { id: 'g-email', type: 'email', required: true, autocomplete: 'off', spellcheck: 'false', placeholder: 'pessoa@exemplo.com', maxlength: '254' });
    const kindLife = el('input', { type: 'radio', name: 'kind', value: 'lifetime', checked: true });
    const kindTemp = el('input', { type: 'radio', name: 'kind', value: 'temporary' });
    const days = el('input', { id: 'g-days', type: 'number', min: '1', max: '3650', value: '30', inputmode: 'numeric', 'aria-label': 'Dias' });
    const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Atalhos de dias' }, [7, 30, 90, 365].map((d) =>
      el('button', { type: 'button', class: 'chip', 'aria-pressed': String(d === 30), onclick: () => { days.value = d; syncChips(); summary(); } }, d === 365 ? '1 ano' : `${d} dias`)));
    const syncChips = () => chips.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.textContent === (days.value === '365' ? '1 ano' : `${days.value} dias`))));
    const daysRow = el('div', { class: 'field days-row', hidden: true }, el('span', {}, 'Duração'), chips, el('div', { class: 'row' }, el('div', { style: { width: '120px' } }, days), el('span', { class: 'muted small-t' }, 'dias, contados a partir do 1º login (ou de agora, se a conta já existe)')));
    const dev = el('input', { id: 'g-dev', type: 'number', min: '1', max: '10', value: '1', inputmode: 'numeric', 'aria-label': 'Número de dispositivos' });
    const step = (d) => { dev.value = Math.min(10, Math.max(1, (Number(dev.value) || 1) + d)); summary(); };
    const plan = el('select', { id: 'g-plan' }, el('option', { value: '' }, 'Automático (Lifetime com o mesmo nº de dispositivos)'));
    const note = el('input', { id: 'g-note', type: 'text', maxlength: '500', placeholder: 'Ex.: parceiro, sorteio, influenciador' });
    const reason = el('textarea', { id: 'g-reason', rows: '2', required: true, minlength: '3', maxlength: '500', placeholder: 'Ex.: cortesia para avaliação do app' });
    const err = el('p', { class: 'banner error', role: 'alert', hidden: true });
    const result = el('div', { hidden: true });
    const sum = el('p', { class: 'muted small-t', 'aria-live': 'polite' });
    const submit = el('button', { class: 'btn primary', type: 'submit' }, el('span', {}, 'Dar licença'));

    function summary() {
      const n = Number(dev.value) || 1;
      const k = kindTemp.checked ? `Temporária de ${Number(days.value) || 0} dias` : 'Vitalícia';
      sum.textContent = `${k}, ${n} ${n === 1 ? 'dispositivo' : 'dispositivos'}${email.value.trim() ? ` para ${email.value.trim()}` : ''}.`;
    }
    const onKind = () => { daysRow.hidden = !kindTemp.checked; summary(); };
    kindLife.addEventListener('change', onKind);
    kindTemp.addEventListener('change', onKind);
    days.addEventListener('input', () => { syncChips(); summary(); });
    dev.addEventListener('input', summary);
    email.addEventListener('input', summary);
    summary();

    api.plans().then((r) => plan.append(...(r.plans || []).filter((p) => p.type !== 'subscription').map((p) => el('option', { value: p.id }, `${p.name} (${p.id})`)))).catch(() => {});

    const form = el('form', { class: 'stack', novalidate: true },
      el('label', { class: 'field', for: 'g-email' }, el('span', {}, 'E-mail da pessoa'), email),
      el('div', { class: 'field' }, el('span', {}, 'Tipo'), el('div', { class: 'kind-pick', role: 'radiogroup' },
        el('label', {}, kindLife, el('b', {}, 'Vitalícia'), el('small', {}, 'Nunca expira')),
        el('label', {}, kindTemp, el('b', {}, 'Temporária'), el('small', {}, 'Por um número de dias')))),
      daysRow,
      el('div', { class: 'form-grid two' },
        el('div', { class: 'field' }, el('span', {}, 'Dispositivos'), el('div', { class: 'stepper' },
          el('button', { class: 'btn', type: 'button', 'aria-label': 'Menos um', onclick: () => step(-1) }, '−'), dev,
          el('button', { class: 'btn', type: 'button', 'aria-label': 'Mais um', onclick: () => step(1) }, '+')), el('span', { class: 'hint' }, 'De 1 a 10.')),
        el('label', { class: 'field', for: 'g-plan' }, el('span', {}, 'Plano ', el('span', { class: 'opt' }, '(opcional)')), plan, el('span', { class: 'hint' }, 'Define nome e recursos da licença.'))),
      el('label', { class: 'field', for: 'g-note' }, el('span', {}, 'Observação ', el('span', { class: 'opt' }, '(opcional)')), note),
      el('label', { class: 'field', for: 'g-reason' }, el('span', {}, 'Motivo'), reason, el('span', { class: 'hint' }, 'Obrigatório. Fica registrado na auditoria.')),
      sum, err, result,
      el('div', { class: 'row' }, submit));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      result.hidden = true;
      [email, days, dev, reason].forEach((i) => i.removeAttribute('aria-invalid'));
      const bad = [];
      if (!email.checkValidity() || !email.value.trim()) bad.push(email);
      if (kindTemp.checked && !(Number(days.value) >= 1 && Number(days.value) <= 3650)) bad.push(days);
      if (!(Number(dev.value) >= 1 && Number(dev.value) <= 10)) bad.push(dev);
      if (reason.value.trim().length < 3) bad.push(reason);
      if (bad.length) {
        bad.forEach((i) => i.setAttribute('aria-invalid', 'true'));
        err.textContent = bad[0] === email ? 'Digite um e-mail válido.' : bad[0] === reason ? 'Escreva o motivo (mínimo 3 caracteres).' : 'Confira os campos destacados.';
        err.hidden = false;
        bad[0].focus();
        return;
      }
      const body = {
        email: email.value.trim(), kind: kindTemp.checked ? 'temporary' : 'lifetime', maxDevices: Number(dev.value),
        ...(kindTemp.checked ? { days: Number(days.value) } : {}), ...(plan.value ? { planId: plan.value } : {}),
        ...(note.value.trim() ? { note: note.value.trim() } : {}), reason: reason.value.trim(),
      };
      try {
        const r = await busy(submit, () => api.createGrant(body));
        const g = r.grant || {};
        result.replaceChildren(el('p', { class: `banner ${g.status === 'applied' ? 'ok' : 'warn'}` }, icon(g.status === 'applied' ? 'info' : 'info'),
          el('span', {}, g.status === 'applied' ? `Licença aplicada na conta de ${g.email}. Já vale no próximo contato do app.` : `${g.email} ainda não tem conta. A licença será aplicada sozinha no primeiro login com este e-mail.`)));
        result.hidden = false;
        toast('Licença dada.');
        email.value = ''; note.value = ''; reason.value = '';
        summary();
        load();
      } catch (ex) {
        err.textContent = errText(ex);
        err.hidden = false;
      }
    });
    return card({ title: 'Dar licença' }, form);
  }

  function howItWorks() {
    return card({ title: 'Como funciona' }, el('div', { class: 'stack' },
      el('div', { class: 'note icon' }, icon('info'), el('span', {}, el('strong', {}, 'A pessoa ainda não tem conta? '), 'Sem problema. A cortesia fica ', el('em', {}, 'aguardando'), ' e é aplicada automaticamente no primeiro login com esse e-mail (Google ou e-mail verificado).')),
      el('ul', { class: 'feed' },
        el('li', {}, el('span', { class: 'mark' }), el('span', { class: 't' }, el('b', {}, 'Vitalícia'), el('span', {}, 'Nunca expira. Pode ser revogada a qualquer momento.')), null),
        el('li', {}, el('span', { class: 'mark' }), el('span', { class: 't' }, el('b', {}, 'Temporária'), el('span', {}, 'Os dias contam a partir da aplicação. No fim, o app avisa que a cortesia terminou. Dá para prorrogar ou tornar vitalícia.')), null),
        el('li', {}, el('span', { class: 'mark' }), el('span', { class: 't' }, el('b', {}, 'Não é venda'), el('span', {}, 'Não gera pedido, não entra na receita e não tem reembolso.')), null))));
  }

  renderSeg();
  await load();
}
