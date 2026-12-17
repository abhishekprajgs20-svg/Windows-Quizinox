// Bridge between the app and the bundled HTML tools (TXT/PDF translator …) that run in an <iframe>.
// postMessage works on every platform (Windows file://, Android WebView), unlike reaching into the iframe directly.
// The tool asks the app to: translate text (native HTTP), read a PDF (offline pdf.js), save a TXT, or build + save a PDF in any script.
import { saveFile } from './native.js';
import { gtRaw } from './translate.js';
const FONT = { deva: '"Noto Sans Devanagari","Nirmala UI","Mangal"', beng: '"Noto Sans Bengali","Nirmala UI","Vrinda"', taml: '"Noto Sans Tamil","Nirmala UI","Latha"', telu: '"Noto Sans Telugu","Nirmala UI","Gautami"', knda: '"Noto Sans Kannada","Nirmala UI","Tunga"', mlym: '"Noto Sans Malayalam","Nirmala UI","Kartika"', gujr: '"Noto Sans Gujarati","Nirmala UI","Shruti"', guru: '"Noto Sans Gurmukhi","Nirmala UI","Raavi"', orya: '"Noto Sans Oriya","Nirmala UI","Kalinga"', arab: '"Noto Naskh Arabic","Segoe UI","Tahoma"', hebr: '"Noto Sans Hebrew","Segoe UI","Arial"', thai: '"Noto Sans Thai","Leelawadee UI","Tahoma"', cjk: '"Noto Sans CJK SC","Microsoft YaHei","Yu Gothic","Malgun Gothic"' };
const SCRIPT = { deva: 'hi mr ne sa gom mai doi bho', beng: 'bn as', taml: 'ta', telu: 'te', knda: 'kn', mlym: 'ml', gujr: 'gu', guru: 'pa', orya: 'or', arab: 'ar fa ps sd ug ku ur', hebr: 'iw yi', thai: 'th', cjk: 'ja ko zh-CN zh-TW' };
const fontFor = lang => { const k = Object.keys(SCRIPT).find(s => SCRIPT[s].split(' ').includes(lang)); return (k ? FONT[k] + ',' : '') + '"Noto Sans","Segoe UI","Nirmala UI",Arial,sans-serif'; };
/** Text → multi-page A4 PDF. Pages are drawn with the device's own fonts, so every script (Devanagari, Tamil, Arabic …) renders correctly on Windows and Android. */
async function textToPdf(text, lang, rtl) {
  const { jsPDF } = await import('jspdf'); const W = 1240, H = 1754, M = 110, FS = 30, LH = 46, font = fontFor(lang);
  const pages = []; let cv, cx, y; const newPage = () => { cv = document.createElement('canvas'); cv.width = W; cv.height = H; cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#111'; cx.textBaseline = 'top'; cx.direction = rtl ? 'rtl' : 'ltr'; cx.textAlign = rtl ? 'right' : 'left'; y = M; pages.push(cv); };
  newPage(); const maxW = W - 2 * M, x0 = rtl ? W - M : M; cx.font = `${FS}px ${font}`;
  const cjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  for (const raw of String(text).split('\n')) {
    const marker = /^===== PAGE \d+ =====$/.test(raw.trim());
    if (marker) { if (y > M) y += LH * 0.5; cx.fillStyle = '#888'; cx.font = `22px ${font}`; cx.fillText(raw.trim(), x0, y); cx.fillStyle = '#111'; cx.font = `${FS}px ${font}`; y += LH; continue; }
    if (!raw.trim()) { y += LH * 0.6; if (y > H - M) newPage(); continue; }
    const units = cjk.test(raw) ? [...raw] : raw.split(/(\s+)/); let line = '';
    const flush = () => { if (y > H - M - LH) newPage(); cx.fillText(line.trimEnd(), x0, y); y += LH; line = ''; };
    for (const w of units) { const t = line + w; if (line && cx.measureText(t).width > maxW) flush(), line = w.trimStart(); else line = t; } if (line.trim()) flush();
  }
  const doc = new jsPDF({ unit: 'px', format: [W, H], compress: true, hotfixes: ['px_scaling'] });
  pages.forEach((p, i) => { if (i) doc.addPage([W, H]); doc.addImage(p.toDataURL('image/jpeg', 0.82), 'JPEG', 0, 0, W, H); p.width = p.height = 1; });
  return doc.output('blob');
}
/** Reads a PDF with the bundled pdf.js and returns, for each page, its width and positioned text items (the tool decides the reading order). */
async function pdfItems(buf) {
  await import('./pdf-engines.js'); const lib = await import('pdfjs-dist/legacy/build/pdf.mjs'); const pdf = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise; const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) { const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 }), c = await page.getTextContent(); pages.push({ vw: vp.width, items: c.items.filter(it => it.str && it.str.trim()).map(it => ({ text: it.str, x: it.transform[4], y: it.transform[5], w: Math.abs(it.width || 0), h: Math.abs(it.height || it.transform[3] || 0) })) }); page.cleanup?.(); }
  return pages;
}
export function installToolBridge({ toast }) {
  window.addEventListener('message', async e => {
    const d = e.data; if (!d || typeof d.type !== 'string' || !d.type.startsWith('QX_')) return;
    if (![...document.querySelectorAll('iframe')].some(f => f.contentWindow === e.source)) return; // only our own tool frames
    const reply = m => { try { e.source.postMessage({ ...m, id: d.id }, '*'); } catch { /* frame closed */ } };
    try {
      if (d.type === 'QX_PING') return reply({ type: 'QX_PONG' });
      if (d.type === 'QX_GT') { const r = await gtRaw(d.q, d.sl, d.tl); return reply({ type: 'QX_GT_RES', ok: true, text: r.text, det: r.det }); }
      if (d.type === 'QX_PDFITEMS') return reply({ type: 'QX_PDFITEMS_RES', ok: true, pages: await pdfItems(d.buf) });
      if (d.type === 'QX_SAVE_TXT') { const r = await saveFile(String(d.name || 'translation.txt'), String(d.text || ''), 'text/plain'); toast?.(`Saved (${r.where}) ✓`); return reply({ type: 'QX_SAVE_TXT_RES', ok: true, where: r.where }); }
      if (d.type === 'QX_SAVE_PDF') { const blob = await textToPdf(d.text, d.lang, !!d.rtl); const r = await saveFile(String(d.name || 'translation.pdf'), blob, 'application/pdf'); toast?.(`PDF saved (${r.where}) ✓`); return reply({ type: 'QX_SAVE_PDF_RES', ok: true, where: r.where }); }
    } catch (err) { reply({ type: d.type + '_RES', ok: false, error: String(err?.message || err) }); }
  });
}
