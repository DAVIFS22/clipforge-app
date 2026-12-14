// Painel do dono — configuração (único arquivo a editar por ambiente).
// Nada aqui é segredo: a config Web do Firebase é pública por natureza e o acesso
// de dono é decidido pela API (OWNER_UIDS), nunca pelo navegador.
export const CONFIG = {
  // Base da API comercial (workers/api). Em produção, troque pelo domínio da API.
  apiBase: ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://127.0.0.1:8787' : 'https://clipforge-api.clipforge-davifs22.workers.dev',

  // Painel do ClipForge Pay (saldos, saque, transações).
  payAdminUrl: 'https://pay.clipforge.app/admin',

  // Firebase Web SDK v11 (modular), carregado do CDN oficial.
  firebaseSdk: 'https://www.gstatic.com/firebasejs/11.0.2',
  firebase: {
    apiKey: 'AIzaSyAGQKEs36FpI_ClFwJYJX2btsyMJ2fWQFA',
    authDomain: 'clipforge-android.firebaseapp.com',
    projectId: 'clipforge-android',
    appId: '1:60125489526:web:7a6cd9b0a7e7892a11b257',
  },
};
