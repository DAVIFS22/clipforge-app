// Whisper on the device (Transformers.js, ONNX Runtime Web), in a worker so the screen never freezes.
// The model is downloaded once and kept in the browser cache (Cache Storage).
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL = 'onnx-community/whisper-base_timestamped';
let asr = null, device = 'wasm';

const files = new Map();
function progress(p) {
  if (!p || !p.file) return;
  if (p.status === 'progress' || p.status === 'done') {
    const f = files.get(p.file) || { loaded: 0, total: 0 };
    if (p.total) f.total = p.total;
    f.loaded = p.status === 'done' ? f.total || f.loaded : p.loaded || f.loaded;
    files.set(p.file, f);
    let loaded = 0, total = 0;
    for (const v of files.values()) { loaded += v.loaded; total += v.total; }
    postMessage({ type: 'progress', loaded, total });
  }
}

async function load(want) {
  const tries = want === 'webgpu' ? [['webgpu', { encoder_model: 'fp32', decoder_model_merged: 'q4' }], ['wasm', 'q8']] : [['wasm', 'q8']];
  let last = null;
  for (const [dev, dtype] of tries) {
    try {
      files.clear();
      asr = await pipeline('automatic-speech-recognition', MODEL, { device: dev, dtype, progress_callback: progress });
      device = dev;
      return;
    } catch (e) { last = e; asr = null; }
  }
  throw last;
}

const BAD = /amara\.org|legendas pela comunidade|legendado por|inscreva-se no canal|obrigad[oa] por assistir/i;

self.onmessage = async (ev) => {
  const m = ev.data || {};
  try {
    if (m.type === 'load') {
      if (!asr) await load(m.device);
      postMessage({ type: 'ready', device });
    } else if (m.type === 'run') {
      if (!asr) await load(m.device);
      // never translate: always task 'transcribe'; language fixed unless the user chose automatic detection
      const opt = { task: 'transcribe', return_timestamps: 'word', chunk_length_s: 30 };
      const LANG = { pt: 'portuguese', en: 'english', es: 'spanish' };
      if (m.language && m.language !== 'auto') opt.language = LANG[m.language] || m.language;
      const out = await asr(m.audio, opt);
      const words = [];
      const text = String(out && out.text || '');
      if (!BAD.test(text)) {
        for (const c of (out && out.chunks) || []) {
          const t = String(c.text || '').trim();
          const [s, e] = c.timestamp || [];
          if (!t || !(s >= 0)) continue;
          const end = e != null && e >= s ? e : s + 0.3;
          words.push({ text: t, start: s + m.offset, end: end + m.offset });
        }
      }
      postMessage({ type: 'result', id: m.id, words });
    }
  } catch (e) {
    postMessage({ type: 'error', id: m.id, message: String((e && (e.message || e.name)) || e) });
  }
};
