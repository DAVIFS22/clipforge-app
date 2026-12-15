// Helpers de interface. Todo dado do servidor entra via textContent (nunca innerHTML).

export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const n = document.createElementNS(tag === 'svg' || tag === 'use' ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.setAttribute('class', v);
    else if (k === 'style') Object.assign(n.style, v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'value' && 'value' in n) n.value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'hidden' || k === 'required') { n[k] = !!v; if (v === true && k !== 'checked' && k !== 'selected') n.setAttribute(k, ''); }
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return n;
}

export const icon = (name, cls) => el('svg', { class: cls, 'aria-hidden': 'true' }, el('use', { href: `#i-${name}` }));

// ------------------------------------------------------------ formatters
const toMs = (v) => (v == null || v === '' ? null : typeof v === 'number' ? v : Date.parse(v));
export const brl = (c) => ((Number(c) || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = (n) => (Number(n) || 0).toLocaleString('pt-BR');
export function dt(v, opts) {
  const ms = toMs(v);
  if (ms == null || Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', opts || { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export const date = (v) => dt(v, { day: '2-digit', month: '2-digit', year: 'numeric' });
export function rel(v) {
  const ms = toMs(v);
  if (ms == null || Number.isNaN(ms)) return '—';
  const s = Math.round((Date.now() - ms) / 1000);
  const fut = s < 0;
  const a = Math.abs(s);
  const t = a < 45 ? 'agora' : a < 3600 ? `${Math.round(a / 60)} min` : a < 86400 ? `${Math.round(a / 3600)} h` : a < 86400 * 45 ? `${Math.round(a / 86400)} d` : null;
  if (t === 'agora') return 'agora';
  if (!t) return date(ms);
  return fut ? `em ${t}` : `há ${t}`;
}
export function timeCell(v) {
  return el('span', { title: dt(v) }, rel(v), el('span', { class: 'sub' }, dt(v)));
}
export function countdownParts(target) {
  const ms = Math.max(0, (toMs(target) ?? 0) - Date.now());
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return { d, h, m, s, done: ms === 0 };
}
export function countdownText(target) {
  const p = countdownParts(target);
  if (p.done) return 'encerrada';
  return p.d > 0 ? `${p.d}d ${p.h}h ${p.m}min` : `${p.h}h ${p.m}min ${p.s}s`;
}
/** value from obj trying camelCase / snake_case alternatives */
export function pick(o, ...keys) {
  if (!o) return undefined;
  for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
}
export const initials = (s) => (s || '?').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
export const platformName = (p) => ({ android: 'Android', windows: 'Windows', linux: 'Linux', 'ios-web': 'iPhone (web)' })[p] || p || '—';

// ------------------------------------------------------------ small components
export function pill(text, tone = '') {
  return el('span', { class: `pill ${tone}` }, text);
}
export function kpi(label, value, { sub, tone, href } = {}) {
  return el(href ? 'a' : 'div', { class: `kpi ${tone || ''}`, href }, el('span', {}, label), el('strong', { class: 'num' }, value), sub != null ? el('small', {}, sub) : null);
}
export function card({ title, desc, actions, flush, id } = {}, ...body) {
  return el('section', { class: `card${flush ? ' flush' : ''}`, id },
    title || actions ? el('div', { class: 'card-head' }, el('div', { class: 'grow' }, title ? el('h2', {}, title) : null, desc ? el('p', {}, desc) : null), actions ? el('div', { class: 'row' }, actions) : null) : null,
    ...body);
}
export function pageHead(title, desc, actions, back) {
  return el('header', { class: 'page-head' },
    el('div', { class: 'grow' }, back ? el('a', { class: 'back', href: back.href }, icon('back'), back.label) : null, el('h1', {}, title), desc ? el('p', {}, desc) : null),
    actions ? el('div', { class: 'row' }, actions) : null);
}
export function btn(label, { kind = '', small = true, onclick, type = 'button', title, disabled, iconName } = {}) {
  return el('button', { class: `btn ${kind}${small ? ' small' : ''}`, type, onclick, title, disabled }, iconName ? icon(iconName) : null, el('span', {}, label));
}
export async function busy(button, fn) {
  if (!button) return fn();
  const prev = button.getAttribute('aria-busy');
  button.setAttribute('aria-busy', 'true');
  button.disabled = true;
  const sp = el('span', { class: 'spin', 'aria-hidden': 'true' });
  button.prepend(sp);
  try {
    return await fn();
  } finally {
    sp.remove();
    button.disabled = false;
    if (prev == null) button.removeAttribute('aria-busy');
  }
}

export function skeletonRows(n = 4) {
  const w = ['w70', 'w50', 'w90', 'w30', 'w70', 'w50'];
  return el('div', { class: 'sk-rows', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => el('span', { class: `sk ${w[i % w.length]}` })));
}
export function emptyState(title, text) {
  return el('div', { class: 'state' }, el('strong', {}, title), text ? el('span', {}, text) : null);
}
export function errorState(err, retry) {
  return el('div', { class: 'state err', role: 'alert' }, icon('alert'), el('strong', {}, 'Não foi possível carregar'), el('span', {}, errText(err)), retry ? btn('Tentar de novo', { onclick: retry }) : null);
}

/**
 * Tabela simples. columns: [{ label, cell(row) => Node|string, cls, r }]
 */
export function table(columns, rows, { empty = ['Nada por aqui', ''], onRow, rowKey, expand } = {}) {
  if (!rows || !rows.length) return emptyState(...empty);
  const tbody = el('tbody', { role: 'rowgroup' });
  for (const r of rows) {
    const tr = el('tr', { role: 'row', class: onRow || expand ? 'clickable' : '', tabindex: onRow || expand ? '0' : null, dataset: rowKey ? { key: rowKey(r) } : undefined });
    for (const c of columns) {
      const v = c.cell(r);
      tr.append(el('td', { role: 'cell', class: [c.cls, c.r ? 'r' : ''].filter(Boolean).join(' ') || null }, el('span', { class: 'cell-label', 'aria-hidden': 'true' }, c.label), el('div', { class: 'cell-value' }, v == null || v === '' ? '-' : v)));
    }
    if (onRow || expand) {
      const go = (e) => {
        if (e.target.closest('button, a, input, select')) return;
        if (expand) {
          const next = tr.nextElementSibling;
          if (next && next.classList.contains('details')) { next.remove(); tr.setAttribute('aria-expanded', 'false'); return; }
          tr.after(el('tr', { role: 'row', class: 'details' }, el('td', { role: 'cell', colspan: String(columns.length) }, expand(r))));
          tr.setAttribute('aria-expanded', 'true');
        } else onRow(r);
      };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } });
    }
    tbody.append(tr);
  }
  return el('div', { class: 'table-wrap' }, el('table', { role: 'table' }, el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' }, columns.map((c) => el('th', { role: 'columnheader', class: c.r ? 'r' : null, scope: 'col' }, c.label)))), tbody));
}

export function jsonBlock(v) {
  return el('pre', { class: 'json' }, typeof v === 'string' ? v : JSON.stringify(v, null, 2));
}

// ------------------------------------------------------------ errors
const CODES = {
  UNAUTHENTICATED: 'Sessão expirada. Entre de novo.',
  INVALID_TOKEN: 'Sessão inválida. Entre de novo.',
  FORBIDDEN: 'Acesso negado: esta conta não é a do proprietário.',
  RATE_LIMITED: 'Muitas ações em pouco tempo. Aguarde um instante.',
  VALIDATION_ERROR: 'Dados inválidos.',
  NOT_FOUND: 'Esta função ainda não existe na API.',
  PLAN_EXISTS: 'Já existe um plano com esse ID.',
  PLAN_NOT_FOUND: 'Plano não encontrado.',
  ACCOUNT_NOT_FOUND: 'Conta não encontrada.',
  DEVICE_NOT_FOUND: 'Dispositivo não encontrado.',
  SESSION_NOT_FOUND: 'Sessão não encontrada ou já encerrada.',
  LICENSE_NOT_FOUND: 'Licença não encontrada.',
  ALREADY_LAUNCHED: 'A versão paga já foi lançada.',
  RELEASE_EXISTS: 'Essa versão já foi publicada para esta plataforma.',
  OFFER_WINDOW_EXISTS: 'Já existe uma janela com esse ID.',
  NOT_IN_REVIEW: 'Este reembolso não está mais em revisão.',
  NOT_QUEUED: 'Este reembolso não está na fila.',
  NOT_REFUNDABLE: 'Este pedido não pode mais ser reembolsado.',
  CLAIM_NOT_FOUND: 'Reivindicação não encontrada.',
  GRANT_NOT_FOUND: 'Cortesia não encontrada.',
  OFFER_WINDOW_TOO_SHORT: 'Uma janela Lifetime precisa durar pelo menos 30 dias.',
  SUBSCRIPTION_BILLING_UNAVAILABLE: 'Planos de assinatura ficam indisponíveis até o ciclo Stripe Billing estar concluído.',
  INVALID_GRANT_PLAN: 'Escolha um plano sem assinatura para conceder uma cortesia.',
  DURATION_REQUIRED: 'Informe a duração da licença temporária.',
  INVALID_DURATION: 'A duração informada não corresponde ao tipo de licença escolhido.',
  NETWORK: 'Sem conexão com a API.',
  INTERNAL: 'Erro interno na API.',
};
export function errText(e) {
  if (!e) return 'Erro desconhecido.';
  const base = CODES[e.code] || e.message || 'Erro desconhecido.';
  if (e.code === 'VALIDATION_ERROR' && e.data?.issues?.length) return `${base} ${e.data.issues.map((i) => `${i.path || 'campo'}: ${i.message}`).join('; ')}`;
  if (e.code === 'NETWORK') return `${base} ${e.message || ''}`.trim();
  if (e.code === 'RATE_LIMITED' && e.data?.retryAfter) return `${base} (${e.data.retryAfter}s)`;
  return base;
}

// ------------------------------------------------------------ toast
export function toast(msg, tone = '') {
  const t = el('div', { class: `toast ${tone}`, role: tone === 'err' ? 'alert' : 'status' }, msg);
  $('toasts').append(t);
  setTimeout(() => {
    t.classList.add('out');
    t.addEventListener('animationend', () => t.remove(), { once: true });
    setTimeout(() => t.remove(), 400);
  }, tone === 'err' ? 6000 : 3200);
}

// ------------------------------------------------------------ dialog
export const REASON_FIELD = {
  name: 'reason', label: 'Justificativa', type: 'textarea', required: true, minLength: 3, maxLength: 500,
  hint: 'Obrigatória. Fica registrada na auditoria.', placeholder: 'Ex.: pedido do cliente por e-mail em 10/12',
};

function fieldNode(f, values) {
  const id = `f-${f.name}-${Math.random().toString(36).slice(2, 7)}`;
  const v = values[f.name] ?? f.value;
  if (f.type === 'checkbox') {
    return el('label', { class: `check ${f.full ? 'full' : ''}` }, el('input', { type: 'checkbox', name: f.name, checked: !!v }), el('span', {}, f.label, f.hint ? el('small', {}, f.hint) : null));
  }
  if (f.type === 'note') return el('div', { class: `note ${f.full !== false ? 'full' : ''}` }, f.content);
  if (f.type === 'custom') return f.render(values);
  let input;
  const common = { id, name: f.name, required: f.required, placeholder: f.placeholder, autocomplete: 'off', 'aria-describedby': f.hint ? `${id}-h` : null };
  if (f.type === 'textarea') input = el('textarea', { ...common, rows: f.rows || 3, maxlength: f.maxLength, minlength: f.minLength }, v ?? '');
  else if (f.type === 'select') {
    input = el('select', common, f.options.map((o) => {
      const [val, lab] = Array.isArray(o) ? o : [o, o];
      return el('option', { value: val, selected: String(v ?? '') === String(val) }, lab);
    }));
  } else {
    input = el('input', {
      ...common, type: f.type === 'money' ? 'text' : f.type || 'text', inputmode: f.type === 'money' ? 'decimal' : f.inputmode,
      value: v ?? '', min: f.min, max: f.max, step: f.step, maxlength: f.maxLength, minlength: f.minLength, pattern: f.pattern, spellcheck: f.type === 'text' ? 'false' : null,
    });
  }
  if (f.oninput) input.addEventListener('input', (e) => f.oninput(e, input.form));
  return el('label', { class: `field ${f.full ? 'full' : ''}`, for: id },
    el('span', {}, f.label, f.required ? null : el('span', { class: 'opt' }, ' (opcional)')),
    input,
    f.hint ? el('span', { class: 'hint', id: `${id}-h` }, f.hint) : null,
    f.after ? f.after : null);
}

/** Lê um campo de valor monetário em reais ("29,90" / "R$ 1.299,00") para centavos. */
export function parseMoney(s) {
  if (s == null) return NaN;
  const t = String(s).replace(/[^\d,.-]/g, '');
  if (!t) return NaN;
  const norm = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(norm);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
export const moneyInput = (cents) => (cents == null ? '' : (cents / 100).toFixed(2).replace('.', ','));
export function toLocalInput(v) {
  const ms = toMs(v);
  if (ms == null || Number.isNaN(ms)) return '';
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = (s) => (s ? new Date(s).toISOString() : null);

/**
 * Abre um diálogo de formulário. submit(values) deve lançar erro para manter aberto.
 * confirmText: exige digitar esse texto para habilitar o botão.
 */
export function openDialog({ title, desc, fields = [], confirm = 'Confirmar', tone = 'primary', confirmText, submit, wide, values = {}, twoCols }) {
  return new Promise((resolve) => {
    const errBox = el('p', { class: 'banner error', role: 'alert', hidden: true });
    const okBtn = el('button', { class: `btn ${tone === 'danger' ? 'danger' : 'primary'}`, type: 'submit' }, el('span', {}, confirm));
    const cancel = el('button', { class: 'btn', type: 'button', value: 'cancel' }, 'Cancelar');
    const body = el('div', { class: 'modal-body' }, el('div', { class: `form-grid ${twoCols ? 'two' : ''}` }, fields.filter(Boolean).map((f) => fieldNode(f, values))));
    let typeBox = null;
    if (confirmText) {
      typeBox = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': `Digite ${confirmText} para confirmar` });
      body.append(el('label', { class: 'field' }, el('span', {}, 'Para confirmar, digite ', el('code', {}, confirmText)), typeBox));
      okBtn.disabled = true;
      typeBox.addEventListener('input', () => { okBtn.disabled = typeBox.value.trim().toUpperCase() !== confirmText.toUpperCase(); });
    }
    body.append(errBox);
    const form = el('form', { method: 'dialog', novalidate: true },
      el('div', { class: 'modal-head' }, el('div', { class: 'grow' }, el('h2', {}, title), desc ? el('p', {}, desc) : null),
        el('button', { class: 'btn ghost icon small', type: 'button', 'aria-label': 'Fechar', onclick: () => close(null) }, icon('x'))),
      body,
      el('div', { class: 'modal-foot' }, cancel, okBtn));
    const dlg = el('dialog', { class: `modal${wide ? ' wide' : ''}`, 'aria-label': title }, form);
    document.body.append(dlg);
    let done = false;
    function close(result) {
      if (done) return;
      done = true;
      dlg.classList.add('closing');
      const fin = () => { dlg.close(); dlg.remove(); };
      setTimeout(fin, 150);
      resolve(result);
    }
    cancel.addEventListener('click', () => close(null));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(null); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      // validation
      let bad = null;
      for (const inp of form.querySelectorAll('input, select, textarea')) {
        inp.removeAttribute('aria-invalid');
        if (inp === typeBox || !inp.name) continue;
        if (!inp.checkValidity() || (inp.required && !String(inp.value).trim())) { inp.setAttribute('aria-invalid', 'true'); bad = bad || inp; }
      }
      if (bad) {
        errBox.textContent = bad.name === 'reason' ? 'Escreva uma justificativa (mínimo 3 caracteres).' : 'Confira os campos destacados.';
        errBox.hidden = false;
        bad.focus();
        return;
      }
      const values = {};
      for (const f of fields.filter(Boolean)) {
        if (!f.name || f.type === 'note' || f.type === 'custom') continue;
        const inp = form.elements[f.name];
        if (!inp) continue;
        values[f.name] = f.type === 'checkbox' ? inp.checked : f.type === 'number' ? (inp.value === '' ? null : Number(inp.value)) : inp.value.trim();
      }
      form.querySelectorAll('[data-custom]').forEach((n) => { values[n.dataset.custom] = n.value; });
      try {
        const r = await busy(okBtn, () => submit(values, form));
        close(r ?? true);
      } catch (err) {
        errBox.replaceChildren(icon('alert'), el('span', {}, errText(err)));
        errBox.hidden = false;
      }
    });
    dlg.showModal();
    const first = form.querySelector('.modal-body input:not([type=checkbox]), .modal-body select, .modal-body textarea');
    if (first && matchMedia('(pointer: fine)').matches) first.focus();
  });
}

/** Ação simples com justificativa obrigatória. */
export function confirmAction({ title, desc, confirm, tone, extra = [], call, success, confirmText }) {
  return openDialog({
    title, desc, confirm, tone, confirmText,
    fields: [...extra, REASON_FIELD],
    submit: async (v) => {
      const r = await call(v);
      if (success) toast(success);
      return r || true;
    },
  });
}
