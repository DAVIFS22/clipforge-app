import { getMe } from './api.js';
import { currentUser } from './auth.js';

const title = document.querySelector('#accessTitle');
const message = document.querySelector('#accessMessage');
const actions = document.querySelector('#accessActions');
const platforms = document.querySelector('#customerPlatforms');
const button = (label, href, primary = false) => `<a class="btn ${primary ? 'btn--primary' : 'btn--secondary'}" href="${href}">${label}</a>`;

function state(heading, text, links = '') {
  title.textContent = heading;
  message.textContent = text;
  actions.innerHTML = links;
  actions.hidden = !links;
  platforms.hidden = true;
}

try {
  const user = await currentUser();
  if (!user) {
    state('Entre com Google', 'Sua conta Google confirma quem você é. Depois, o servidor verifica se há licença para esta conta.',
      button('Entrar com Google', '/entrar?next=%2Fdownloads', true) + button('Ver planos', '/#planos'));
  } else {
    const token = await user.getIdTokenResult();
    if (token.claims?.firebase?.sign_in_provider !== 'google.com') {
      state('Entre com Google para continuar', 'Este acesso exige uma conta Google. Entre novamente usando o botão Google.',
        button('Entrar com Google', '/entrar?next=%2Fdownloads', true));
    } else {
    const me = await getMe();
    const entitled = me.license?.status === 'active' || (Array.isArray(me.licenses) && me.licenses.some((license) => license.status === 'active' && license.entitled));
    if (!entitled) {
      state('Esta conta ainda não tem uma licença ativa', 'Depois da confirmação do pagamento, consulte novamente com a mesma conta usada no checkout.',
        button('Ver planos', '/#planos', true) + button('Minha conta', '/conta'));
    } else {
      state('Licença confirmada', 'Escolha sua plataforma abaixo. Os instaladores serão liberados aqui quando a entrega privada estiver pronta.');
      platforms.hidden = false;
    }
    }
  }
} catch {
  state('Não foi possível confirmar a licença', 'Tente novamente mais tarde ou abra Minha conta. Nenhum link de instalação foi liberado.',
    button('Minha conta', '/conta', true) + button('Tentar novamente', '/downloads'));
}
