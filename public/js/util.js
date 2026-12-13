export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const brl = (cents) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const TZ = 'America/Sao_Paulo';
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ }) : '');
export const fmtDateTime = (d) => {
  if (!d) return '';
  const x = new Date(d);
  return `${x.toLocaleDateString('pt-BR', { timeZone: TZ })} às ${x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })}`;
};
export const mb = (b) => (b ? Math.round(b / 1048576) + ' MB' : '');
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Live countdown to `endsAt` inside `root` ([data-cd-d|h|m|s], [data-cd-end]).
 * Hides `root` when there is no date or it has passed. Ticks once a second, only while visible.
 */
export function countdown(root, endsAt, onEnd) {
  const end = endsAt ? Date.parse(endsAt) : NaN;
  if (!root) return;
  clearInterval(root._cdTimer);
  if (root._cdVis) document.removeEventListener('visibilitychange', root._cdVis);
  if (Number.isNaN(end) || end <= Date.now()) { root.hidden = true; if (!Number.isNaN(end) && onEnd) onEnd(); return; }
  root.hidden = false;
  const endEl = root.querySelector('[data-cd-end]');
  if (endEl) endEl.textContent = `Termina em ${new Date(end).toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: 'long', year: 'numeric' })}, às ${new Date(end).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })} (horário de Brasília).`;
  const cells = { d: root.querySelector('[data-cd-d]'), h: root.querySelector('[data-cd-h]'), m: root.querySelector('[data-cd-m]'), s: root.querySelector('[data-cd-s]') };
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => {
    const left = end - Date.now();
    if (left <= 0) { clearInterval(root._cdTimer); root.hidden = true; if (onEnd) onEnd(); return; }
    const t = Math.floor(left / 1000);
    cells.d.textContent = String(Math.floor(t / 86400));
    cells.h.textContent = pad(Math.floor((t % 86400) / 3600));
    cells.m.textContent = pad(Math.floor((t % 3600) / 60));
    cells.s.textContent = pad(t % 60);
  };
  tick();
  const run = () => { clearInterval(root._cdTimer); if (!document.hidden) { tick(); root._cdTimer = setInterval(tick, 1000); } };
  root._cdVis = run;
  document.addEventListener('visibilitychange', run);
  run();
}

/** Button busy state that keeps the button's width (no layout shift while the label changes). */
export function busy(btn, on, label) {
  if (!btn) return;
  if (on) {
    btn.dataset.label = btn.dataset.label || btn.innerHTML;
    btn.style.minWidth = btn.offsetWidth + 'px';
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    btn.innerHTML = `<span class="spin" aria-hidden="true"></span><span>${esc(label || 'Aguarde')}</span>`;
  } else {
    btn.disabled = false; btn.removeAttribute('aria-busy');
    if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    delete btn.dataset.label;
  }
}

export const icon = (id, cls = 'i') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
