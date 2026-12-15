import { api } from '../api.js';
import { actionLabel, eventLabel, statusPill } from '../labels.js';
import { brl, btn, busy, card, dt, el, emptyState, errorState, kpi, num, pageHead, platformName, skeletonRows, table } from '../ui.js';

function list(root, title, description, sources) {
  const boxes = sources.map(() => el('div', { 'aria-live': 'polite' }, skeletonRows()));
  const refresh = btn('Atualizar', { onclick: (e) => busy(e.currentTarget, load) });
  root.append(pageHead(title, description, refresh), ...sources.map((s, i) => card({ title: s.title, flush: true }, boxes[i])));
  async function load() {
    await Promise.all(sources.map(async (source, i) => {
      const box = boxes[i];
      box.setAttribute('aria-busy', 'true');
      try {
        const result = await source.load();
        box.replaceChildren(source.render(result));
      } catch (error) {
        box.replaceChildren(errorState(error, (e) => busy(e.currentTarget, load)));
      } finally {
        box.removeAttribute('aria-busy');
      }
    }));
  }
  return load();
}

const col = (label, cell) => ({ label, cell });
const rows = (columns, entries, empty) => table(columns, entries, { empty: [empty, ''] });
const refunds = {
  title: 'Reembolsos',
  load: () => api.refunds(),
  render: (r) => rows([
    col('Pedido', x => x.order_id),
    col('Situação', x => statusPill(x.status)),
    col('Solicitado em', x => dt(x.created_at)),
  ], r.refunds, 'Nenhum reembolso registrado'),
};

export function security(root, ctx) {
  const sections = {
    alertas: { title: 'Alertas em aberto', load: () => api.securityEvents(false), render: (r) => rows([
      col('Evento', x => eventLabel(x.type)),
      col('Severidade', x => statusPill(x.severity)),
      col('Data', x => dt(x.ts)),
    ], r.events, 'Nenhum alerta em aberto') },
    legado: { title: 'Pedidos de legado em revisão', load: () => api.legacyClaims('pending_review'), render: (r) => rows([
      col('Pedido', x => x.id), col('Situação', x => statusPill(x.status)), col('Data', x => dt(x.created_at)),
    ], r.claims, 'Nenhum pedido de legado em revisão') },
    antiviolacao: { title: 'Relatórios recentes', load: () => api.securityReports(), render: (r) => rows([
      col('Relatório', x => x.id), col('Classificação', x => statusPill(x.classification)), col('Data', x => dt(x.ts)),
    ], r.reports, 'Nenhum relatório registrado') },
    reembolsos: refunds,
  };
  const selected = Object.hasOwn(sections, ctx.params[0]) ? ctx.params[0] : 'alertas';
  const links = [['alertas','Alertas'], ['legado','Legado'], ['antiviolacao','Antiviolação'], ['reembolsos','Reembolsos']];
  root.append(el('nav', { class: 'row', 'aria-label': 'Seções de segurança' }, links.map(([id, label]) =>
    el('a', { class: 'btn small', href: '#/seguranca/' + id, 'aria-current': selected === id ? 'page' : null }, label))));
  return list(root, 'Segurança', 'Consulte alertas e ocorrências do ClipForge.', [sections[selected]]);
}

export function releases(root) {
  return list(root, 'Versões', 'Consulte as versões registradas e o tipo de distribuição.', [{
    title: 'Versões registradas', load: () => api.releases(),
    render: (r) => rows([
      col('Plataforma', x => platformName(x.platform)),
      col('Versão', x => x.version),
      col('Distribuição', x => x.r2_key ? 'Privada por licença' : 'Sem arquivo privado'),
      col('Publicação', x => dt(x.published_at)),
    ], r.releases, 'Nenhuma versão registrada'),
  }]);
}

export function finance(root) {
  return list(root, 'Financeiro', 'Consulte vendas e reembolsos sem alterar o checkout.', [{
    title: 'Resumo de pagamentos', load: () => api.stats(),
    render: (s) => {
      if (!s.revenue) return emptyState('Resumo indisponível');
      return el('div', { class: 'kpis' },
        kpi('Vendas pagas', brl(s.revenue.grossCents)),
        kpi('Reembolsos', brl(s.revenue.refundedCents)),
        kpi('Compradores', num(s.buyers)));
    },
  }, refunds]);
}

export function audit(root) {
  return list(root, 'Auditoria', 'Consulte o histórico de alterações feitas no painel.', [{
    title: 'Histórico de alterações', load: () => api.audit(),
    render: (r) => rows([
      col('Ação', x => actionLabel(x.action)),
      col('Motivo', x => x.reason),
      col('Data', x => dt(x.ts)),
    ], r.entries, 'Nenhuma alteração registrada'),
  }]);
}
