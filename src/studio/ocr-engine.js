// OCR engine (v3.7): Tesseract (WebAssembly) running in a Web Worker, fully offline (engine + English + Hindi data are bundled in /ocr).
// Image clean-up (grayscale, contrast stretch, adaptive threshold, upscale/downscale) happens on a canvas before recognition.
// The worker is created on demand and shut down after 3 idle minutes so phones are not kept busy or out of memory.
const BASE = () => new URL((import.meta.env?.BASE_URL || './') + 'ocr/', document.baseURI).href;
let worker = null, workerLangs = '', idleT = null, busy = Promise.resolve(), curProgress = null;

/* ---------- language data → IndexedDB (works for file:// in Electron, Android WebView and web alike) ---------- */
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('keyval-store'); r.onupgradeneeded = () => r.result.createObjectStore('keyval'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbGet = async k => { const db = await idb(); return new Promise((res, rej) => { const q = db.transaction('keyval').objectStore('keyval').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
const idbPut = async (k, v) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('keyval', 'readwrite'); t.objectStore('keyval').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); };
const xhrBytes = url => new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer'; x.onload = () => ((x.status === 200 || x.status === 0) && x.response?.byteLength ? res(new Uint8Array(x.response)) : rej(new Error('Missing OCR data file: ' + url))); x.onerror = () => rej(new Error('Could not read OCR data file: ' + url)); x.send(); });
async function ensureLang(code) { const k = `./${code}.traineddata`; try { if (await idbGet(k)) return; } catch { /* fall through */ } const bytes = await xhrBytes(BASE() + `lang/${code}.traineddata.gz`); await idbPut(k, bytes); }

export const LANGS = { eng: 'English', hin: 'Hindi', 'eng+hin': 'English + Hindi' };
async function getWorker(lang, onProgress) {
  clearTimeout(idleT); curProgress = onProgress;
  if (worker && workerLangs === lang) return worker;
  await killWorker();
  const { createWorker } = await import('tesseract.js');
  for (const c of lang.split('+')) await ensureLang(c);
  worker = await createWorker(lang, 1, { workerPath: BASE() + 'worker.min.js', corePath: BASE() + 'core', workerBlobURL: false, cacheMethod: 'write', gzip: true, logger: m => curProgress?.(m) });
  await worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' }); workerLangs = lang; return worker;
}
async function killWorker() { clearTimeout(idleT); const w = worker; worker = null; workerLangs = ''; try { await w?.terminate(); } catch { /* */ } }
const armIdle = () => { clearTimeout(idleT); idleT = setTimeout(killWorker, 180000); };
export const cancelOcr = () => killWorker();

/* ---------- image helpers ---------- */
export async function fileToBitmap(file) { try { if (window.createImageBitmap) return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* */ } return new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { res(i); }; i.onerror = () => rej(new Error('Could not open this image')); i.src = u; }); }
export function toCanvas(src, maxSide = 2400) { const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height; const k = Math.min(1, maxSide / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; }
export function rotateCanvas(c, deg) { const r = ((deg % 360) + 360) % 360; if (!r) return c; const o = document.createElement('canvas'); const sw = r === 90 || r === 270; o.width = sw ? c.height : c.width; o.height = sw ? c.width : c.height; const x = o.getContext('2d'); x.translate(o.width / 2, o.height / 2); x.rotate(r * Math.PI / 180); x.drawImage(c, -c.width / 2, -c.height / 2); return o; }
export function cropCanvas(c, r) { if (!r) return c; const x = Math.round(r.x * c.width), y = Math.round(r.y * c.height), w = Math.max(8, Math.round(r.w * c.width)), h = Math.max(8, Math.round(r.h * c.height)); const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h); return o; }
/** mode: none | photo (grayscale + contrast) | document (adaptive black & white — best for pages, notes, faint print) */
export function enhance(c, mode = 'document') {
  const w = c.width, h = c.height;
  // text of ~20px height works best: upscale small pictures, never beyond 3000px
  let s = 1; const m = Math.max(w, h); if (m < 1100) s = Math.min(2, 1400 / m); const o = document.createElement('canvas'); o.width = Math.round(w * s); o.height = Math.round(h * s); const ctx = o.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0, o.width, o.height);
  if (mode === 'none') return o;
  const W = o.width, H = o.height, img = ctx.getImageData(0, 0, W, H), d = img.data, g = new Uint8ClampedArray(W * H); let lo = 255, hi = 0; const hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; g[j] = v; hist[v]++; }
  const tot = W * H; let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > tot * 0.01 && lo === 255) lo = v; if (acc > tot * 0.99) { hi = v; break; } } if (hi <= lo) { lo = 0; hi = 255; }
  const sc = 255 / (hi - lo); for (let j = 0; j < g.length; j++) g[j] = Math.max(0, Math.min(255, (g[j] - lo) * sc));
  if (mode === 'photo') { for (let i = 0, j = 0; i < d.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = g[j]; } ctx.putImageData(img, 0, 0); return o; }
  // adaptive threshold with an integral image (mean of a local window, ~1/16 of the width)
  const I = new Float64Array((W + 1) * (H + 1)); for (let y = 1; y <= H; y++) { let row = 0; for (let x = 1; x <= W; x++) { row += g[(y - 1) * W + x - 1]; I[y * (W + 1) + x] = I[(y - 1) * (W + 1) + x] + row; } }
  const r = Math.max(12, Math.round(Math.min(W, H) / 32)), T = 0.9;
  for (let y = 0; y < H; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(H - 1, y + r); for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(W - 1, x + r); const n = (x1 - x0 + 1) * (y1 - y0 + 1); const sum = I[(y1 + 1) * (W + 1) + x1 + 1] - I[y0 * (W + 1) + x1 + 1] - I[(y1 + 1) * (W + 1) + x0] + I[y0 * (W + 1) + x0]; const v = g[y * W + x] < (sum / n) * T ? 0 : 255; const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; } }
  ctx.putImageData(img, 0, 0); return o;
}
/** Recognise one canvas. Calls run strictly one after another (a phone cannot do two at once). */
export function recognize(canvas, { lang = 'eng', psm = '3', onProgress } = {}) {
  const job = busy.then(async () => {
    const w = await getWorker(lang, m => { if (m.status === 'recognizing text') onProgress?.(m.progress); else if (/loading|initializ/i.test(m.status)) onProgress?.(0, m.status); });
    await w.setParameters({ tessedit_pageseg_mode: String(psm) });
    const { data } = await w.recognize(canvas); armIdle();
    const words = (data.words || []).filter(x => x.text?.trim()); const low = words.filter(x => x.confidence < 60).length;
    return { text: data.text || '', confidence: Math.round(data.confidence || 0), words: words.length, lowWords: low };
  });
  busy = job.catch(() => {}); return job;
}
/** Light clean-up of recognised text. */
export function tidy(text, { reflow = true } = {}) {
  let t = String(text || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/(\w)-\n(\w)/g, '$1$2').replace(/[ \t]{2,}/g, ' ').replace(/[|¦]{2,}/g, ' ');
  if (reflow) t = t.split(/\n{2,}/).map(p => p.replace(/\n(?!\s*(?:[-•*·]|\d+[.)]|[A-Z]\.|\([a-z0-9]+\)))/g, ' ')).join('\n\n');
  return t.replace(/\n{3,}/g, '\n\n').trim();
}
/** Render PDF pages (scanned PDFs) to canvases for OCR. */
export async function pdfPages(file, onInfo) {
  await import('../pdf-engines.js'); const lib = await import('pdfjs-dist/legacy/build/pdf.mjs'); const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await lib.getDocument({ data, isEvalSupported: false }).promise; onInfo?.(pdf.numPages);
  return { n: pdf.numPages, async page(i, scale = 2) { const p = await pdf.getPage(i); const vp = p.getViewport({ scale }); const k = Math.min(1, 2600 / Math.max(vp.width, vp.height)); const v2 = p.getViewport({ scale: scale * k }); const c = document.createElement('canvas'); c.width = Math.round(v2.width); c.height = Math.round(v2.height); await p.render({ canvasContext: c.getContext('2d'), viewport: v2 }).promise; p.cleanup?.(); return c; } };
}
