// Hero demo: plays the real ClipForge app flow scene by scene (ported from the downloads site).
// Pauses off-screen and when the tab is hidden; under reduced motion each scene shows its end state.
const tour = document.querySelector('#product-tour')?.shadowRoot;
const $ = (id) => tour?.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
function whenVisible(el, run, threshold) {
  let inView = false, on = null;
  const upd = () => { const v = inView && !document.hidden; if (v !== on) { on = v; run(v); } };
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { inView = es[es.length - 1].isIntersecting; upd(); }, { threshold: threshold || 0.15 }).observe(el);
  else { inView = true; upd(); }
  document.addEventListener('visibilitychange', upd);
}

  // ---------- drawn podcast studio (people + set), used by both demos
  const GUY = (cls, x) => `<div class="guy ${cls}" style="--x:${x}%"><i class="hb"></i><i class="bd"></i><i class="hd"><i class="hr"></i><i class="mo"></i></i></div>`;
  function studio(kind) {
    const [type, who] = kind.split(' ');
    const people = type === 'duo' ? GUY('f', 27) + GUY('', 71) : GUY(who || '', 50);
    return `<div class="studio ${type}"><video muted loop playsinline preload="none" src="/media/pexels-podcast-clip.mp4"></video>${people}</div>`;

  }
  // ---------- hero phone: plays the real app flow, scene by scene
  // built after the first paint so the hero text shows (LCP) before the ~2k-node demo is constructed
  function demo() {
    tour.querySelectorAll('#screen [data-st]').forEach((el) => el.insertAdjacentHTML('afterbegin', studio(el.dataset.st)));
    const scr = $('screen'), phone = $('phone'), stage = $('stage'), rail = $('rail'), dots = $('dots'), fing = $('fing'), bell = $('bell'), apill = $('apill'), tb = $('tb');
    const scenes = [...scr.querySelectorAll('.sc')], tabs = [...tb.querySelectorAll('span')];
    let timers = [], frames = [], cur = -1;
    const at = (ms, fn) => { timers.push(setTimeout(fn, RM ? 0 : ms)); };
    const tween = (ms, fn) => {
      if (RM) { fn(1); return; }
      const t0 = performance.now();
      const step = (t) => { const p = Math.min(1, (t - t0) / ms); fn(p); if (p < 1) frames.push(requestAnimationFrame(step)); };
      frames.push(requestAnimationFrame(step));
    };
    const stopAll = () => { timers.forEach(clearTimeout); frames.forEach(cancelAnimationFrame); timers = []; frames = []; };
    const ease = (p) => 1 - Math.pow(1 - p, 3);
    const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');

    // finger: moves to an element (layout offsets, so the 3D tilt does not matter) and taps it
    function pos(el) { let x = el.offsetWidth / 2, y = el.offsetHeight / 2, e = el; while (e && e !== scr) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return [x, y]; }
    function tap(el, after) {
      const [x, y] = pos(el);
      fing.classList.remove('rip'); fing.style.transform = `translate(${x}px, ${y}px)`; fing.classList.add('show');
      at(640, () => {
        fing.classList.add('press', 'rip'); el.classList.add('prs');
        at(170, () => { fing.classList.remove('press'); el.classList.remove('prs'); if (after) after(); });
      });
    }
    const hideF = () => fing.classList.remove('show');

    // scene builders (bars, words) — built once
    const rnd = (i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
    const s3 = scenes[2], s4 = scenes[3], s5 = scenes[4], s6 = scenes[5], s7 = scenes[6];
    s3.querySelector('.wv').innerHTML = Array.from({ length: 26 }, (_, i) => `<i style="--d:${(-rnd(i) * .8).toFixed(2)}s"></i>`).join('');
    const WORDS = 'então o segredo que ninguém te conta é que o primeiro resultado demora mas quando vem muda tudo'.split(' ');
    s3.querySelector('.tx').innerHTML = '<u class="mono">[12:04]</u>' + WORDS.map((w, i) => `<span style="--d:${(.2 + i * .19).toFixed(2)}s">${w} </span>`).join('');
    const HOT = [[5, 9], [15, 18], [28, 32]];
    s4.querySelector('.hb').innerHTML = Array.from({ length: 36 }, (_, i) => { const hot = HOT.some(([a, b]) => i >= a && i <= b); const h = hot ? 60 + rnd(i) * 40 : 18 + rnd(i + 7) * 42; return `<i class="${hot ? 'h' : ''}" style="height:${h.toFixed(0)}%"></i>`; }).join('')
      + [[7, 92, .1], [16.5, 88, .25], [30, 96, .4]].map(([b, v, d]) => `<span class="mk" style="left:${((b + .5) / 36 * 100).toFixed(1)}%;--d:${d}s">${v}</span>`).join('');
    const SEG = [['sp', 6], ['si', 2.6, '1,2s'], ['sp', 5], ['si', 2.4, '0,9s'], ['sp', 4], ['sp', 3], ['si', 3.2, '1,6s'], ['sp', 5]];
    let bi = 0;
    s5.querySelector('.wf').insertAdjacentHTML('afterbegin', SEG.map(([k, g, lab]) => `<div class="${k}" style="--g:${g}">${Array.from({ length: Math.round(g * 3) }, () => { bi++; const h = k === 'si' ? 4 + rnd(bi) * 6 : 22 + rnd(bi) * 74; return `<i style="--h:${h.toFixed(0)}%"></i>`; }).join('')}${lab ? `<em>${lab}</em>` : ''}</div>`).join(''));

    const RAT = [['9:16', 9 / 16], ['4:5', 4 / 5], ['1:1', 1], ['16:9', 16 / 9]], SPK = [.27, .71], NAMES = ['Ana', 'Bruno'];
    function frame(sp, ri) {
      const r = RAT[ri][1], w = Math.min(1, r * 9 / 16), l = Math.max(0, Math.min(1 - w, SPK[sp] - w / 2));
      s6.style.setProperty('--cl', l.toFixed(4)); s6.style.setProperty('--cw', w.toFixed(4)); s6.style.setProperty('--r', Math.min(r, 1).toFixed(4));
      s6.querySelectorAll('.studio').forEach((st) => st.querySelectorAll('.guy').forEach((g, k) => g.classList.toggle('talk', k === sp)));
      s6.querySelectorAll('.fb').forEach((f, k) => f.classList.toggle('act', k === sp));
      s6.querySelectorAll('.rat span').forEach((s, k) => s.classList.toggle('on', k === ri));
      s6.querySelector('.who').textContent = NAMES[sp]; s6.querySelector('.rt').textContent = RAT[ri][0];
    }
    const PH = [
      { st: 'karaoke', name: 'Karaokê', hl: '#FFE600', l: [['O', 'SEGREDO', 'QUE'], ['NINGUÉM', 'TE', 'CONTA']], zoom: 1 },
      { st: 'box', name: 'Caixa', hl: '#22d3ee', l: [['É', 'QUE', 'O'], ['PRIMEIRO', 'RESULTADO']] },
      { st: 'clean', name: 'Limpa', l: [['Demora, mas quando'], ['vem, muda tudo.']], all: 1 },
    ];

    const S = [
      { t: 'Escolha o vídeo', d: 'Da galeria, do computador ou colando um link do YouTube, da Twitch ou da Kick.', a: ['link', 'YouTube, Twitch, Kick ou galeria'], b: ['img', 'Vídeos longos'], ms: 4900, tab: 0, pill: ['', 'No aparelho'],
        run(el) {
          at(450, () => tap(el.querySelector('.url'), () => { el.classList.add('k1'); at(120, () => el.classList.add('k2')); }));
          at(2150, () => { el.classList.add('k3'); hideF(); });
          at(3350, () => { el.classList.add('k4'); tap(el.querySelector('.go')); });
        } },
      { t: 'Ajuste do seu jeito', d: 'Quantos clipes (até 100), formato, estilo e cor da legenda, qualidade — e o novo Cortar silêncios.', a: ['grid', 'De 3 a 100 clipes'], b: ['cut', 'Novo: cortar silêncios'], ms: 4500, tab: 0, pill: ['', 'No aparelho'],
        reset(el) { el.querySelectorAll('.q span').forEach((s, k) => s.classList.toggle('on', k === 0)); el.querySelector('.qn').textContent = '3 clipes'; el.querySelector('.gn').textContent = '3'; },
        run(el) {
          const q = el.querySelectorAll('.q span');
          at(500, () => tap(q[2], () => { q.forEach((s, k) => s.classList.toggle('on', k === 2)); el.querySelector('.qn').textContent = '10 clipes'; el.querySelector('.gn').textContent = '10'; }));
          at(1750, () => tap(el.querySelector('.xsw'), () => el.classList.add('k1')));
          at(3050, () => tap(el.querySelector('.go')));
        } },
      { t: 'Transcreve cada palavra', d: 'No próprio aparelho ou com IAs grátis (Groq, Gemini e outras): se uma chega no limite, a próxima assume.', a: ['cc', 'Palavra por palavra'], b: ['spark', 'Chaves de IA opcionais'], ms: 4800, tab: 0, pill: ['ai', 'IA grátis'],
        reset(el) { el.querySelector('.pc').textContent = '0%'; el.querySelector('.val').style.strokeDashoffset = 326.73; el.querySelector('.pn').textContent = 'Groq'; el.querySelector('.ctr span').textContent = 'Transcrevendo'; },
        run(el) {
          const pc = el.querySelector('.pc'), val = el.querySelector('.val'), pn = el.querySelector('.pn');
          el.classList.add('k1');
          tween(3900, (p) => { const e = ease(p); pc.textContent = Math.round(e * 100) + '%'; val.style.strokeDashoffset = (326.73 * (1 - e)).toFixed(1); });
          ['Gemini', 'Cerebras'].forEach((n, k) => at(1500 + k * 1300, () => { pn.textContent = n; pn.classList.remove('flip'); void pn.offsetWidth; pn.classList.add('flip'); }));
          at(4000, () => { el.classList.add('k2'); el.querySelector('.ctr span').textContent = 'Concluído'; });
        } },
      { t: 'A IA acha os melhores trechos', d: 'Lê a conversa inteira e dá uma nota para cada trecho — ganchos, emoção e frases de impacto — sem repetir.', a: ['spark', 'Nota de 0 a 100'], b: ['grid', 'Os melhores primeiro'], ms: 4700, tab: 0, pill: ['ai', 'IA grátis'],
        reset(el) { el.querySelectorAll('.mi em').forEach((e) => { e.style.setProperty('--p', 0); e.firstChild.textContent = '0'; }); },
        run(el) {
          el.classList.add('k1');
          at(1450, () => {
            el.classList.add('k2');
            const ems = [...el.querySelectorAll('.mi em')];
            tween(1200, (p) => { const e = ease(p); ems.forEach((m) => { const v = Math.round(e * m.dataset.v); m.style.setProperty('--p', v); m.firstChild.textContent = v; }); });
          });
        } },
      { t: 'Corta os silêncios', d: 'Novo: as pausas sem fala saem de dentro do clipe e o corte fica dinâmico. A legenda acompanha.', a: ['cut', 'Pausas removidas'], b: ['cc', 'Legenda sincronizada'], ms: 5000, tab: 0, pill: ['run', 'Cortando'],
        reset(el) { el.querySelector('.t0').textContent = '0:58'; el.querySelector('.t1').textContent = '0:58'; },
        run(el) {
          at(500, () => el.classList.add('k1'));
          at(1700, () => { el.classList.add('k2'); tween(950, (p) => { const t = mmss(58 - 14 * ease(p)); el.querySelector('.t0').textContent = t; el.querySelector('.t1').textContent = t; }); });
          at(2900, () => el.classList.add('k3'));
        } },
      { t: 'Enquadra quem está falando', d: 'O corte vertical segue o rosto de quem fala, quadro a quadro — em 9:16, 4:5, 1:1 ou 16:9.', a: ['face', 'Rosto detectado'], b: ['grid', '9:16 · 4:5 · 1:1 · 16:9'], ms: 5600, tab: 0, pill: ['run', 'Enquadrando'],
        reset() { frame(0, 0); },
        run(el) {
          at(350, () => el.classList.add('k1'));
          at(1300, () => frame(1, 0));
          at(2600, () => frame(0, 0));
          at(3500, () => tap(el.querySelectorAll('.rat span')[1], () => frame(0, 1)));
          at(4500, () => { hideF(); frame(0, 2); });
        } },
      { t: 'Legendas que prendem', d: 'Palavra por palavra, no estilo karaokê, caixa ou limpa, com a cor de destaque que você escolher.', a: ['cc', 'Karaokê · Caixa · Limpa'], b: ['spark', 'Cor de destaque'], ms: 5800, tab: 0, pill: ['', 'Pronto'],
        reset(el) { el.querySelector('.cap').innerHTML = ''; el.querySelector('.lk').classList.remove('on'); el.querySelector('.studio').classList.remove('zoom'); },
        run(el) {
          const cap = el.querySelector('.cap'), stl = el.querySelector('.stl'), st = el.querySelector('.studio'), guy = el.querySelector('.guy');
          guy.classList.add('talk');
          let t = 350;
          PH.forEach((ph) => {
            const words = ph.l.flat();
            at(t, () => {
              cap.className = 'cap ' + ph.st; cap.style.setProperty('--hl', ph.hl || '#fff'); stl.textContent = ph.name;
              cap.innerHTML = ph.l.map((line) => '<div>' + line.map((w) => `<span>${w}</span>`).join(' ') + '</div>').join('');
              const sp = [...cap.querySelectorAll('span')];
              if (ph.all) { sp.forEach((s) => s.classList.add('v')); return; }
              sp.forEach((s, k) => at(k * 290, () => { if (sp[k - 1]) sp[k - 1].classList.remove('cur'); s.classList.add('v', 'cur'); if (ph.zoom && k === 1) st.classList.add('zoom'); if (ph.zoom && k === 4) st.classList.remove('zoom'); }));
            });
            t += ph.all ? 1500 : words.length * 290 + 550;
          });
          at(1900, () => el.querySelector('.lk').classList.add('on'));
        } },
      { t: 'Pronto para postar', d: 'O sino avisa quando termina. Salve na galeria ou compartilhe direto no TikTok, Reels e Shorts.', a: ['bell', 'Aviso quando termina'], b: ['down', '720p · 1080p · máxima'], ms: 5400, tab: 1, pill: ['', 'Pronto'],
        reset(el) { el.querySelector('.sv').classList.remove('ok'); el.querySelector('.sv span').textContent = 'Salvar todos na galeria'; },
        run(el) {
          at(250, () => { $('notif').classList.add('show'); bell.classList.add('has'); });
          at(2100, () => $('notif').classList.remove('show'));
          at(2500, () => tap(el.querySelector('.sv'), () => { el.classList.add('k1'); el.querySelector('.sv').classList.add('ok'); el.querySelector('.sv span').textContent = 'Salvos na galeria'; }));
          at(4400, hideF);
        } },
    ];

    S.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Passo ' + (i + 1) + ': ' + s.t); b.innerHTML = '<i></i>'; b.addEventListener("click", () => go(i)); dots.appendChild(b); });
    function chip(el, [ic, tx]) { el.classList.add('swap'); setTimeout(() => { el.querySelector('use').setAttribute('href', '#i-' + ic); el.querySelector('span').textContent = tx; el.classList.remove('swap'); }, 260); }

    function go(i) {
      stopAll();
      const prev = cur; cur = (i + S.length) % S.length; const s = S[cur], el = scenes[cur];
      scenes.forEach((e, k) => {
        if (k === cur) return;
        if (k === prev && prev !== -1) { e.classList.remove('on'); e.classList.add('out'); }
        else { e.classList.add('notr'); e.classList.remove('on', 'out'); }
      });
      el.classList.add('notr'); el.classList.remove('on', 'out', 'k1', 'k2', 'k3', 'k4');
      if (s.reset) s.reset(el);
      void el.offsetWidth;
      scenes.forEach((e) => e.classList.remove('notr'));
      el.classList.add('on');
      if (cur === 0) bell.classList.remove('has');
      $('notif').classList.remove('show'); hideF(); fing.classList.remove('press', 'rip');
      tb.style.setProperty('--ti', s.tab); tabs.forEach((t, k) => t.classList.toggle('on', k === s.tab));
      apill.className = 'xpill ' + s.pill[0]; apill.textContent = s.pill[1];
      [...dots.children].forEach((b, k) => { b.classList.toggle('done', k < cur); b.classList.remove('on'); if (k === cur) { b.style.setProperty('--d', s.ms + 'ms'); void b.offsetWidth; b.classList.add('on'); } });
      rail.classList.add('chg');
      setTimeout(() => { $('railT').innerHTML = `<em>${cur + 1}/${S.length}</em>${esc(s.t)}`; $('railD').textContent = s.d; rail.classList.remove('chg'); }, prev === -1 ? 0 : 200);
      chip($('fa'), s.a); chip($('fb'), s.b);
      scr.querySelectorAll('video').forEach(video => {
        if (el.contains(video) && !RM) video.play().catch(() => {});
        else video.pause();
      });
      s.run(el);
      if (!RM) timers.push(setTimeout(() => go(cur + 1), s.ms));
    }
    let manuallyPaused = false;
    const pause = document.createElement('button');
    pause.type = 'button';
    pause.textContent = 'Pausar demonstração';
    pause.style.cssText = 'min-height:44px;padding:8px 16px;border:1px solid #52525b;border-radius:10px;background:#18181b;color:#f4f4f5;margin-top:12px;cursor:pointer';
    rail.appendChild(pause);
    pause.addEventListener('click', () => {
      manuallyPaused = !manuallyPaused;
      pause.textContent = manuallyPaused ? 'Continuar demonstração' : 'Pausar demonstração';
      pause.setAttribute('aria-pressed', String(manuallyPaused));
      setLive(!manuallyPaused);
    });
    function setLive(v) {
      v = v && !manuallyPaused;
      if (!v) scr.querySelectorAll('video').forEach(video => video.pause());
      rail.classList.toggle('paused', !v); scr.classList.toggle('paused', !v); phone.classList.toggle('paused', !v);
      if (v) go(cur < 0 ? 0 : cur); else stopAll();
    }
    go(0); stopAll();
    whenVisible(stage, setLive, 0.2);
}
if ($('screen')) requestAnimationFrame(() => setTimeout(demo, 0));
