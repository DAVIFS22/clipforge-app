// Public release notes only. Installer URLs are intentionally excluded while licensed delivery is prepared.
import { getVersionManifest, getReleases } from './api.js';
import { $, esc, fmtDate } from './util.js';

const PLAT = { android: 'Android', windows: 'Windows', linux: 'Linux', ios: 'iPhone' };
const card = (title, date, notes, tags = []) => `<article class="card rel"><div class="rel__h"><h3 class="h3">${esc(title)}${tags.map((t) => `<span class="tag${t === 'ATUAL' ? '' : ' tag--plat'}">${esc(t)}</span>`).join('')}</h3><span class="rel__d">${esc(fmtDate(date))}</span></div><p>${esc(notes || 'Melhorias e correções.')}</p></article>`;
const clean = (s) => String(s || '').replace(/[#*_`>]/g, '').replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8).join('\n');

async function current() {
  const items = new Map(); // platform -> {version, date, notes}
  try {
    const v = await getVersionManifest();
    items.set('android', { version: v.versionName, date: v.publishedAt, notes: v.notes });
    for (const k of ['windows', 'linux']) { const p = (v.platforms || {})[k]; if (p && p.version) items.set(k, { version: p.version, date: p.publishedAt, notes: p.notes }); }
  } catch { /* optional */ }
  try {
    for (const r of await getReleases()) {
      const have = items.get(r.platform);
      if (!have || (r.publishedAt && Date.parse(r.publishedAt) > Date.parse(have.date || 0))) items.set(r.platform, { version: r.version, date: r.publishedAt, notes: r.notes });
    }
  } catch { /* API offline: version.json is enough */ }
  if (!items.size) { $('#current').innerHTML = '<p class="muted">Não foi possível carregar as versões agora.</p>'; return; }
  $('#current').innerHTML = [...items].map(([k, x]) => card(`${PLAT[k] || k} ${x.version}`, x.date, x.notes, ['ATUAL'])).join('');
}

async function history() {
  try {
    const list = await getReleases();
    if (!list.length) throw new Error('empty');
    $('#history').innerHTML = list.map((x) => card(`${PLAT[x.platform] || x.platform} ${x.version}`, x.publishedAt, x.notes, [PLAT[x.platform] || x.platform])).join('');
  } catch {
    $('#history').innerHTML = '<p class="muted">Não há notas adicionais cadastradas agora. Os arquivos de instalação não estão disponíveis por links públicos.</p>';
  }
}
current(); history();
