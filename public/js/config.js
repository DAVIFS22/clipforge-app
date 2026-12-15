// ============================================================================
// ClipForge site: the ONE place for endpoints and public config. No secrets here
// (Firebase web config is public by design; access is enforced by Firebase rules
// and by the API, which verifies every ID token).
// ============================================================================
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

export const CONFIG = {
  // Commercial API (workers/api). Production URL still to be decided by the owner.
  API_BASE: LOCAL ? 'http://127.0.0.1:8787' : 'https://clipforge-api.clipforge-davifs22.workers.dev',
  // ClipForge Pay (workers/pay): browser checkout API + hosted checkout page.
  PAY_BASE: LOCAL ? 'http://localhost:8788' : 'https://clipforge-pay.clipforge-davifs22.workers.dev',
  // Release manifest kept by the release script (Android + platforms.windows/linux).
  VERSION_URL: 'https://clipforge-app-nine.vercel.app/version.json',
  IOS_WEB_APP: 'https://clipforge-app-nine.vercel.app/app/',
  COMMUNITY_URL: 'https://clipforge-comunidade.vercel.app/',
  // Version ids of the legal documents (shown on each page and sent when the user accepts them).
  LEGAL_VERSION: '2026-12-10',
  FIREBASE: {
    apiKey: 'AIzaSyAGQKEs36FpI_ClFwJYJX2btsyMJ2fWQFA',
    authDomain: 'clipforge-android.firebaseapp.com',
    projectId: 'clipforge-android',
    appId: '1:60125489526:web:7a6cd9b0a7e7892a11b257',
  },
  FIREBASE_SDK: 'https://www.gstatic.com/firebasejs/11.10.0',
};
