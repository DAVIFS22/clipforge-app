// Keep the login page from showing an endless spinner if a module or service stalls.
const boot = document.getElementById('boot');
function showRecovery() {
  if (!boot || boot.hidden || boot.dataset.recovery) return;
  boot.dataset.recovery = '1';
  const box = document.createElement('div');
  box.className = 'gate-card';
  const title = document.createElement('strong');
  title.textContent = 'O painel não carregou';
  const message = document.createElement('p');
  message.textContent = 'Confira a conexão e tente de novo.';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn primary';
  retry.textContent = 'Recarregar painel';
  retry.addEventListener('click', () => location.reload());
  box.append(title, message, retry);
  boot.replaceChildren(box);
}
const watchdog = setTimeout(showRecovery, 12_000);
import('./app.js').catch(() => {
  clearTimeout(watchdog);
  showRecovery();
});
