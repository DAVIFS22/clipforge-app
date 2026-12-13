import { getMe } from './api.js';
import { currentUser } from './auth.js';

const title = document.querySelector('#accessTitle');
const message = document.querySelector('#accessMessage');
const actions = document.querySelector('#accessActions');
const button = (label, href, primary = false) => `<a class="btn ${primary ? 'btn--primary' : 'btn--secondary'}" href="${href}">${label}</a>`;

function state(heading, text, links = '') {
  title.textContent = heading;
  message.textContent = text;
  actions.innerHTML = links;
  actions.hidden = !links;
}

try {
  const user = await currentUser();
  if (!user) {
    state('Entre para consultar o acesso', 'Use a conta ClipForge. A página não divulga endereços públicos de instaladores.',
      button('Entrar', '/entrar?next=%2Fdownloads', true) + button('Ver planos', '/#planos'));
  } else {
    const me = await getMe();
    const entitled = me.license?.status === 'active' || (Array.isArray(me.licenses) && me.licenses.some((license) => license.status === 'active' && license.entitled));
    if (!entitled) {
      state('Esta conta ainda não tem uma licença ativa', 'Depois da confirmação do pagamento, consulte novamente com a mesma conta usada no checkout.',
        button('Ver planos', '/#planos', true) + button('Minha conta', '/conta'));
    } else {
      state('Licença confirmada', 'Os arquivos atuais foram preservados, mas estão temporariamente indisponíveis para download enquanto a entrega licenciada é preparada. Não use links antigos de releases.');
    }
  }
} catch {
  state('Não foi possível confirmar a licença', 'Tente novamente mais tarde ou abra Minha conta. Nenhum link de instalação foi liberado.',
    button('Minha conta', '/conta', true) + button('Tentar novamente', '/downloads'));
}
