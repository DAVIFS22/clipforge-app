// Rótulos pt-BR para códigos da API (status, ações de auditoria, eventos).
import { pill } from './ui.js';

const S = {
  // contas / licenças
  active: ['Ativa', 'ok'], blocked: ['Bloqueada', 'err'], revoked: ['Revogada', 'err'], refunded: ['Reembolsada', 'warn'], suspended: ['Suspensa', 'err'],
  // dispositivos
  authorized: ['Autorizado', 'ok'], removed: ['Removido', ''],
  // pedidos
  paid: ['Pago', 'ok'], chargeback: ['Chargeback', 'err'], canceled: ['Cancelado', ''],
  // reembolsos
  requested: ['Solicitado', 'info'], completed: ['Concluído', 'ok'], queued_retry: ['Na fila', 'warn'], manual_review: ['Em revisão', 'warn'], rejected: ['Recusado', ''],
  // legado
  granted: ['Concedida', 'ok'], pending_review: ['Em revisão', 'warn'], approved: ['Aprovada', 'ok'],
  // cortesias
  pending: ['Aguardando 1º login', 'warn'], applied: ['Aplicada', 'ok'], expired: ['Expirada', ''],
  // anti-tamper
  strong: ['Forte', 'err'], weak: ['Fraco', 'warn'], none: ['Só registro', ''], session_blocked: ['Sessão bloqueada', 'warn'], banned: ['Suspenso após revisão', 'err'],
  // severidade
  high: ['Alta', 'err'], warn: ['Média', 'warn'], info: ['Info', ''],
};
export const statusPill = (s) => {
  const [t, tone] = S[s] || [s || '—', ''];
  return pill(t, tone);
};

export const SOURCE = { purchase: 'Compra', legacy: 'Legado', admin: 'Admin', subscription: 'Assinatura', admin_grant: 'Cortesia' };
export const KIND = { lifetime: 'Vitalícia', subscription: 'Assinatura', temporary: 'Temporária', free: 'Gratuita' };

const ACTIONS = {
  'plan.create': 'Plano criado', 'plan.update': 'Plano alterado',
  'offer_window.create': 'Janela de oferta criada', 'offer_window.update': 'Janela de oferta alterada',
  'config.update': 'Configuração alterada', 'paid.launch': 'Versão paga lançada',
  'account.block': 'Conta bloqueada', 'account.unblock': 'Conta desbloqueada', 'account.ban': 'Conta banida', 'account.unban': 'Banimento removido',
  'device.revoke': 'Dispositivo revogado', 'device.block': 'Dispositivo bloqueado', 'device.unblock': 'Dispositivo desbloqueado',
  'session.end': 'Sessão encerrada',
  'license.grant': 'Licença concedida', 'license.revoke': 'Licença revogada', 'license.reactivate': 'Licença reativada', 'license.change_plan': 'Plano da licença trocado',
  'release.publish': 'Versão publicada',
  'legacy.approve': 'Legado aprovado', 'legacy.reject': 'Legado recusado',
  'refund.approve': 'Reembolso aprovado', 'refund.reject': 'Reembolso recusado', 'refund.retry': 'Reembolso reenviado',
  'security.ack': 'Alerta reconhecido',
  'grant.create': 'Cortesia criada', 'grant.revoke': 'Cortesia revogada', 'license.extend': 'Licença prorrogada', 'license.convert_lifetime': 'Licença virou vitalícia',
};
export const actionLabel = (a) => ACTIONS[a] || a;

const EVENTS = {
  'device.simultaneous_use': 'Mesma instalação em uso simultâneo (possível clone)',
  'device.clone_suspected': 'Muitos inícios de sessão no mesmo aparelho',
  'device.many_ips': 'Aparelho com muitos IPs em 1 hora',
  'device.many_registrations': 'Muitos aparelhos registrados em 30 dias',
  'device.removal_cooldown_hit': 'Limite de remoções de aparelho atingido',
  'session.refresh_reuse': 'Token de renovação reutilizado',
  'session.over_limit': 'Sessões acima do limite',
  'legacy.claim_flagged': 'Reivindicação de legado sinalizada',
  'refund.pay_failed': 'Falha ao pedir reembolso ao Pay',
  'tamper.strong': 'Violação forte detectada', 'tamper.weak': 'Sinal fraco de violação',
  'device.removed': 'Dispositivo removido', 'device.limit_rejected': 'Recusado: limite de dispositivos',
  'license.granted': 'Licença concedida', 'license.revoked': 'Licença revogada',
  'session.start': 'Sessão iniciada', 'session.end': 'Sessão encerrada', 'session.refresh': 'Sessão renovada',
};
export const eventLabel = (t) => EVENTS[t] || (t && t.startsWith('payment.') ? `Pagamento: ${t.slice(8)}` : t);

export const SIGNALS = {
  apk_signature_mismatch: 'Assinatura do APK diferente', manifest_tampered: 'Manifesto alterado', engine_tampered: 'Engine alterada',
  pass_forged: 'Passe offline forjado', pass_signature_invalid: 'Assinatura do passe inválida', license_tampered: 'Licença adulterada',
  root: 'Root', debugger: 'Depurador', debuggable: 'Build depurável', frida: 'Frida', xposed: 'Xposed', magisk: 'Magisk', emulator: 'Emulador',
  clock_rollback: 'Relógio voltado', installer_unknown: 'Instalador desconhecido',
};
