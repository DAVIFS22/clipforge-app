// Shared on every page: header state, full-screen menu, account link hint, footer year.
const $ = (s, r = document) => r.querySelector(s);

// header hairline once the page scrolls
const nav = $('#nav');
if (nav) {
  let queued = false;
  const upd = () => { queued = false; nav.classList.toggle('is-scrolled', scrollY > 8); };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(upd); } }, { passive: true });
  upd();
}

// full-screen menu (phones/tablets): focus moves in, Escape closes, focus returns to the trigger
const sheet = $('#menu'), openBtn = $('[data-menu-open]'), closeBtn = $('[data-menu-close]');
if (sheet && openBtn) {
  const setOpen = (open) => {
    sheet.classList.toggle('is-open', open);
    sheet.inert = !open;
    openBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('is-locked', open);
    if (open) (closeBtn || sheet).focus(); else openBtn.focus({ preventScroll: true });
  };
  openBtn.addEventListener('click', () => setOpen(true));
  closeBtn && closeBtn.addEventListener('click', () => setOpen(false));
  sheet.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.classList.contains('is-open')) setOpen(false); });
  matchMedia('(min-width: 1080px)').addEventListener('change', (m) => { if (m.matches && sheet.classList.contains('is-open')) setOpen(false); });
}

// "Entrar" becomes "Minha conta" when this browser has signed in before (hint only; /conta checks for real)
try {
  if (localStorage.getItem('cf.signedIn') === '1') document.querySelectorAll('[data-account-link]').forEach((a) => { a.textContent = 'Minha conta'; a.href = '/conta'; });
} catch { /* storage blocked */ }

document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
