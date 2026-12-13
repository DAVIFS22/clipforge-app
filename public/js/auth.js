// Firebase Auth (web SDK v11, modular), loaded on demand from gstatic so pages that never
// touch the account do not pay for it.
import { CONFIG } from './config.js';

let ready = null;

export function firebase() {
  if (!ready) {
    ready = (async () => {
      const [{ initializeApp }, auth] = await Promise.all([
        import(`${CONFIG.FIREBASE_SDK}/firebase-app.js`),
        import(`${CONFIG.FIREBASE_SDK}/firebase-auth.js`),
      ]);
      const app = initializeApp(CONFIG.FIREBASE);
      const a = auth.getAuth(app);
      a.languageCode = 'pt';
      return { auth: a, m: auth };
    })();
  }
  return ready;
}

/** Resolves with the current user (or null) once Firebase has restored the session. */
export async function currentUser() {
  const { auth, m } = await firebase();
  await auth.authStateReady();
  return auth.currentUser;
}

export async function onUser(cb) {
  const { auth, m } = await firebase();
  return m.onAuthStateChanged(auth, cb);
}

export async function idToken(force = false) {
  const u = await currentUser();
  return u ? u.getIdToken(force) : null;
}

export async function signInEmail(email, password) {
  const { auth, m } = await firebase();
  return m.signInWithEmailAndPassword(auth, email, password);
}

export async function signUpEmail(name, email, password) {
  const { auth, m } = await firebase();
  const cred = await m.createUserWithEmailAndPassword(auth, email, password);
  if (name) await m.updateProfile(cred.user, { displayName: name });
  try { await m.sendEmailVerification(cred.user); } catch { /* optional */ }
  return cred;
}

export async function signInGoogle() {
  const { auth, m } = await firebase();
  const p = new m.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  return m.signInWithPopup(auth, p);
}

export async function resetPassword(email) {
  const { auth, m } = await firebase();
  return m.sendPasswordResetEmail(auth, email);
}

export async function signOut() {
  const { auth, m } = await firebase();
  return m.signOut(auth);
}

/** Firebase error code -> message in pt-BR, never the raw English text. */
export function authMessage(err) {
  const c = (err && err.code) || '';
  const map = {
    'auth/invalid-email': 'Escreva um e-mail válido, como nome@exemplo.com.',
    'auth/missing-email': 'Escreva seu e-mail.',
    'auth/missing-password': 'Escreva sua senha.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/email-already-in-use': 'Este e-mail já tem conta. Entre com ele ou recupere a senha.',
    'auth/weak-password': 'Use uma senha com pelo menos 8 caracteres.',
    'auth/too-many-requests': 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
    'auth/network-request-failed': 'Sem conexão. Confira a internet e tente de novo.',
    'auth/popup-closed-by-user': 'A janela do Google foi fechada antes de terminar.',
    'auth/cancelled-popup-request': 'A janela do Google foi fechada antes de terminar.',
    'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente de novo.',
    'auth/unauthorized-domain': 'Este endereço ainda não está autorizado para login. Avise o suporte.',
    'auth/operation-not-allowed': 'Este tipo de login ainda não está ativado. Use o Google ou avise o suporte.',
    'auth/account-exists-with-different-credential': 'Este e-mail já tem conta com outro tipo de login. Entre do jeito que usou antes.',
  };
  return map[c] || 'Não foi possível concluir agora. Tente de novo em instantes.';
}
