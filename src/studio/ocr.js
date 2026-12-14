// OCR · Photo to Text (v3.7): camera / gallery / PDF / paste / drag-drop → clean-up → crop & rotate → offline Tesseract (English, Hindi) → editable text → Notes / Flashcards / Quiz / Mains / Reference.
import { C, setC, esc, $, $$, S, save, uid, head, ui, empty, toast, hasAI, when, download, slug } from './core.js';
import * as E from './ocr-engine.js';
const cfg = () => S('ocr', { hist: [], lang: 'eng', mode: 'document', psm: '3', reflow: true });
let items = [], out = '', stat = null, running = false, prog = { i: 0, n: 0, p: 0, msg: '' };
const isNative = () => { try { return !!window.Capacitor?.isNativePlatform?.(); } catch { return false; } };
const thumb = c => { const t = document.createElement('canvas'); const k = Math.min(1, 140 / Math.max(c.width, c.height)); t.width = Math.round(c.width * k); t.height = Math.round(c.height * k); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.6); };
/** Shared helpers for sending text to other parts of the app. */
export function addNote(title, body) { const n = S('notes', { items: [] }); const it = { id: uid(), parent: null, title, body, tags: ['ocr'], pin: false, created: Date.now(), updated: Date.now(), order: Date.now(), chat: [] }; n.items.push(it); save(); return it; }
export async function toFlashcards(text) { const m = await import('../upsc/flash.js'); const lines = text.split(/\n+/).map(s => s.trim()).filter(s => s.length > 25); const cards = lines.slice(0, 60).map(l => { const p = l.split(/\s[-–—:]\s/); return p.length > 1 ? { front: p[0].slice(0, 160), back: p.slice(1).join(' — ') } : { front: l.slice(0, 90) + '…', back: l }; }); const r = m.addCardsToDeck('OCR scans', cards, 'OCR'); return r.added; }

export function page(ctx) {
  setC(ctx); const c = cfg(); const hasText = !!out.trim();
  ui(head('OCR · PHOTO TO TEXT', 'Read text from photos & scans', 'Works offline on phone and laptop — English and Hindi. Add photos, screenshots or a scanned PDF, tidy and crop them, then turn the text into notes, flashcards, a quiz or mains questions.') +
   `<div class="u-glass"><div class="u-row"><button class="u-acc" id="ocFile">📁 Photos / PDF</button>${isNative() ? '' : '<button class="secondary" id="ocCam">📸 Webcam</button>'}<button class="secondary" id="ocShot">📷 Take photo</button><button class="secondary" id="ocPaste">📋 Paste image</button></div>
    <div class="ocr-drop" id="ocDrop">…or drag &amp; drop images / a PDF here, or press Ctrl+V to paste a screenshot</div>
    <div class="u-form" style="margin-top:8px"><label>Language<select class="u-in" id="ocLang">${Object.entries(E.LANGS).map(([k, v]) => `<option value="${k}" ${c.lang === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>Clean-up<select class="u-in" id="ocMode"><option value="document" ${c.mode === 'document' ? 'selected' : ''}>Document (black &amp; white) — best for pages</option><option value="photo" ${c.mode === 'photo' ? 'selected' : ''}>Photo (contrast)</option><option value="none" ${c.mode === 'none' ? 'selected' : ''}>None</option></select></label><label>Layout<select class="u-in" id="ocPsm"><option value="3" ${c.psm === '3' ? 'selected' : ''}>Auto (columns &amp; paragraphs)</option><option value="6" ${c.psm === '6' ? 'selected' : ''}>One block of text</option><option value="4" ${c.psm === '4' ? 'selected' : ''}>One column</option><option value="7" ${c.psm === '7' ? 'selected' : ''}>One line</option><option value="11" ${c.psm === '11' ? 'selected' : ''}>Scattered text</option></select></label><label class="ocr-chk"><input type="checkbox" id="ocReflow" ${c.reflow ? 'checked' : ''}/> Join broken lines into paragraphs</label></div></div>` +
   (items.length ? `<div class="ocr-items">${items.map((it, i) => `<div class="ocr-item"><img src="${it.th}" alt=""/><div class="ocr-ib"><b>${esc(it.name)}</b><small>${it.res ? `${it.res.confidence}% sure · ${it.res.words} words` : 'not read yet'}</small><div class="u-row"><button class="mini" data-rot="${i}" data-d="270" title="Rotate left">⟲</button><button class="mini" data-rot="${i}" data-d="90" title="Rotate right">⟳</button><button class="mini" data-crop="${i}">✂ Crop</button><button class="mini" data-rm="${i}">✕</button></div></div></div>`).join('')}</div>
    <div class="u-row" style="margin:10px 0"><button class="u-acc" id="ocRun" ${running ? 'disabled' : ''}>${running ? 'Reading…' : `▶ Read text (${items.length} ${items.length === 1 ? 'image' : 'images'})`}</button>${running ? '<button class="secondary" id="ocStop">■ Stop</button>' : ''}<button class="textbtn" id="ocClear">Clear all</button></div>
    ${running ? `<div class="u-bar"><i style="width:${Math.round(((prog.i + prog.p) / Math.max(1, prog.n)) * 100)}%"></i></div><div class="u-sub">${esc(prog.msg || '')} (image ${Math.min(prog.i + 1, prog.n)} of ${prog.n})</div>` : ''}` : '') +
   (hasText ? `<div class="u-glass"><div class="u-row" style="justify-content:space-between"><h3 style="margin:0">Recognised text</h3>${stat ? `<span class="u-sub">${stat.confidence}% average confidence · ${stat.words} words${stat.low ? ` · <b style="color:#f6cd7d">${stat.low} uncertain</b> (check numbers and names)` : ''}</span>` : ''}</div>
    <textarea class="u-in ocr-out" id="ocOut" data-listen spellcheck="false">${esc(out)}</textarea>
    <div class="u-row" style="margin-top:8px"><button class="secondary" id="ocCopy">⧉ Copy</button><button class="secondary" id="ocTxt">⇩ .txt</button><button class="secondary" id="ocNote">🗒 To Notes</button><button class="secondary" id="ocFlash">🃏 To Flashcards</button><button class="secondary" id="ocQuiz">▶ Make quiz</button><button class="secondary" id="ocMains">✍ To Mains questions</button><button class="secondary" id="ocRef">📚 To Reference</button><button class="secondary" id="ocTidy">✨ Tidy text</button></div></div>` : '') +
   (!items.length && !hasText ? `<div class="u-glass">${empty('📷', 'Nothing to read yet', 'Add a photo of a page, a screenshot or a scanned PDF above. For best results: good light, hold the phone straight above the page, keep the text sharp.')}</div>` : '') +
   (c.hist.length ? `<div class="u-glass" style="margin-top:12px"><h3>Recent scans</h3>${c.hist.slice(0, 8).map((h, i) => `<div class="yt-w" data-h="${i}"><b>${esc(h.title)}</b><small class="u-sub">${esc(when(h.at))} · ${h.text.length} characters</small></div>`).join('')}<button class="textbtn" id="ocHClear">Clear history</button></div>` : '') +
   '<div class="u-sub" style="margin-top:10px">Printed text works best. Handwriting is read less reliably — always check names, numbers and dates. The first scan after opening takes a few seconds while the engine starts; nothing is uploaded anywhere.</div>');
  wire();
}
function wire() {
  const c = cfg(); const sv = (k, v) => { c[k] = v; save(); };
  $('#ocLang').onchange = e => sv('lang', e.target.value); $('#ocMode').onchange = e => sv('mode', e.target.value); $('#ocPsm').onchange = e => sv('psm', e.target.value); $('#ocReflow').onchange = e => sv('reflow', e.target.checked);
  const pick = (accept, capture) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !capture; if (capture) i.setAttribute('capture', 'environment'); i.onchange = () => addFiles([...i.files]); i.click(); };
  $('#ocFile').onclick = () => pick('image/*,application/pdf'); $('#ocShot').onclick = () => pick('image/*', true); $('#ocCam')?.addEventListener('click', webcam);
  $('#ocPaste').onclick = async () => { try { const cl = await navigator.clipboard.read(); const fs = []; for (const it of cl) for (const t of it.types) if (t.startsWith('image/')) fs.push(new File([await it.getType(t)], 'pasted.png', { type: t })); fs.length ? addFiles(fs) : toast('No image on the clipboard'); } catch { toast('Press Ctrl+V on this page to paste a screenshot'); } };
  const dz = $('#ocDrop'); dz.ondragover = e => { e.preventDefault(); dz.classList.add('on'); }; dz.ondragleave = () => dz.classList.remove('on'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('on'); addFiles([...e.dataTransfer.files]); };
  $$('[data-rot]').forEach(b => b.onclick = () => { const it = items[+b.dataset.rot]; it.canvas = E.rotateCanvas(it.canvas, +b.dataset.d); it.th = thumb(it.canvas); page(C); });
  $$('[data-rm]').forEach(b => b.onclick = () => { items.splice(+b.dataset.rm, 1); page(C); }); $$('[data-crop]').forEach(b => b.onclick = () => cropDlg(+b.dataset.crop));
  $('#ocClear')?.addEventListener('click', () => { items = []; out = ''; stat = null; page(C); }); $('#ocRun')?.addEventListener('click', run); $('#ocStop')?.addEventListener('click', () => { E.cancelOcr(); running = false; toast('Stopped'); page(C); });
  const o = $('#ocOut'); if (o) { o.oninput = () => { out = o.value; }; const text = () => (o.value || '').trim();
    $('#ocCopy').onclick = async () => { try { await navigator.clipboard.writeText(text()); toast('Copied ✓'); } catch { o.select(); document.execCommand('copy'); toast('Copied ✓'); } };
    $('#ocTxt').onclick = () => download(`ocr-${slug(firstLine(text()))}.txt`, text(), 'text/plain'); $('#ocTidy').onclick = () => { out = E.tidy(text(), { reflow: c.reflow }); page(C); };
    $('#ocNote').onclick = () => { const n = addNote(firstLine(text()) || 'OCR scan', text()); toast('Saved to Notes ✓'); return n; };
    $('#ocFlash').onclick = async () => { try { toast(`${await toFlashcards(text())} cards added to “OCR scans” ✓`); } catch (e) { toast(e.message); } };
    $('#ocQuiz').onclick = () => { if (!hasAI()) { toast('Add an AI key in Settings → AI to generate questions'); return C.setTab('settings'); } C.aiGenerator({ source: 'paste', sourceText: text(), subject: 'General', types: ['mcq'], count: 8 }); };
    $('#ocMains').onclick = () => { window.__mainsInbox = text(); C.setTab('mains'); }; $('#ocRef').onclick = () => { window.__refInbox = { title: firstLine(text()), body: text() }; C.setTab('refs'); };
  }
  $$('[data-h]').forEach(r => r.onclick = () => { out = c.hist[+r.dataset.h].text; stat = null; page(C); }); $('#ocHClear')?.addEventListener('click', () => { c.hist = []; save(); page(C); });
}
const firstLine = t => (t.split('\n').find(l => l.trim().length > 3) || '').trim().slice(0, 70);
async function addFiles(files) {
  const imgs = files.filter(f => f.type?.startsWith('image/') || /\.(png|jpe?g|webp|bmp|heic)$/i.test(f.name)), pdfs = files.filter(f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
  if (!imgs.length && !pdfs.length) return toast('Please choose a photo or a PDF'); toast('Preparing…');
  for (const f of imgs) { try { const b = await E.fileToBitmap(f); const cv = E.toCanvas(b); items.push({ name: f.name || 'photo', canvas: cv, th: thumb(cv) }); b.close?.(); } catch (e) { toast(e.message); } }
  for (const f of pdfs) await addPdf(f); page(C);
}
const askText = (title, msg, val) => new Promise(res => { const { el, close } = C.modal(`<div class="eyebrow">PDF</div><h2>${esc(title)}</h2><p class="u-sub">${esc(msg)}</p><input class="u-in" id="atv" value="${esc(val)}"/><div class="u-row" style="margin-top:12px"><button class="u-acc" id="atOk">OK</button><button class="textbtn" id="atNo">Cancel</button></div>`); const done = v => { close(); res(v); }; $('#atOk', el).onclick = () => done($('#atv', el).value); $('#atNo', el).onclick = () => done(null); });
async function addPdf(f) {
  try {
    const doc = await E.pdfPages(f); let from = 1, to = Math.min(doc.n, 15);
    if (doc.n > 1) { const a = await askText(`This PDF has ${doc.n} pages`, 'Which pages should be read? Example: 1-5 (up to 40 pages at a time).', `1-${Math.min(doc.n, 15)}`); if (a === null) return; const m = a.match(/(\d+)\s*[-–]\s*(\d+)/) || a.match(/(\d+)/); if (m) { from = Math.max(1, +m[1]); to = Math.min(doc.n, +(m[2] || m[1]), from + 39); } }
    for (let p = from; p <= to; p++) { toast(`Rendering page ${p}…`); const cv = await doc.page(p); items.push({ name: `${f.name} · p${p}`, canvas: cv, th: thumb(cv) }); }
  } catch (e) { toast('Could not open the PDF: ' + e.message); }
}
async function run() {
  if (running || !items.length) return; const c = cfg(); running = true; out = ''; const parts = []; let cs = 0, ws = 0, low = 0; prog = { i: 0, n: items.length, p: 0, msg: 'Starting the OCR engine…' }; page(C);
  try {
    for (let i = 0; i < items.length && running; i++) {
      const it = items[i]; prog.i = i; prog.p = 0; let cv = it.canvas; if (it.crop) cv = E.cropCanvas(cv, it.crop); cv = E.enhance(cv, c.mode);
      let last = 0; const r = await E.recognize(cv, { lang: c.lang, psm: c.psm, onProgress: (p, m) => { prog.p = p; prog.msg = m ? 'Loading language data…' : 'Reading text…'; const now = Date.now(); if (now - last > 400) { last = now; const bar = $('.u-bar i'); if (bar) bar.style.width = Math.round(((prog.i + prog.p) / prog.n) * 100) + '%'; const s = $('.u-bar + .u-sub'); if (s) s.textContent = `${prog.msg} (image ${prog.i + 1} of ${prog.n})`; } } });
      it.res = r; cs += r.confidence * r.words; ws += r.words; low += r.lowWords; const t = E.tidy(r.text, { reflow: c.reflow }); parts.push(items.length > 1 ? `— ${it.name} —\n${t}` : t); cv.width = cv.height = 1;
    }
    out = parts.join('\n\n').trim(); stat = { confidence: ws ? Math.round(cs / ws) : 0, words: ws, low };
    if (out) { c.hist = [{ title: firstLine(out) || 'Scan', text: out.slice(0, 30000), at: Date.now() }, ...c.hist].slice(0, 20); save(); } else toast('No text was found. Try “Document” clean-up, a straighter photo, or crop to the text.');
  } catch (e) { toast('OCR failed: ' + e.message); } finally { running = false; page(C); }
}
function cropDlg(i) {
  const it = items[i]; const url = it.canvas.toDataURL('image/jpeg', 0.85); let r = it.crop ? { ...it.crop } : { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
  const { el, close } = C.modal(`<div class="eyebrow">CROP</div><h2>Select the text area</h2><p class="u-sub">Drag the box or its corner. Cropping out margins, photos and other columns improves accuracy.</p><div class="crop-stage" id="cs"><img src="${url}" alt="" draggable="false"/><div class="crop-box" id="cb"><i id="ch"></i></div></div><div class="u-row" style="margin-top:12px"><button class="u-acc" id="cOk">Apply</button><button class="secondary" id="cReset">Whole image</button><button class="textbtn" id="cNo">Cancel</button></div>`);
  const st = $('#cs', el), box = $('#cb', el), hd = $('#ch', el); const draw = () => { box.style.left = r.x * 100 + '%'; box.style.top = r.y * 100 + '%'; box.style.width = r.w * 100 + '%'; box.style.height = r.h * 100 + '%'; }; draw();
  let mode = null, sx = 0, sy = 0, o = null; const pt = e => { const b = st.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }; };
  box.onpointerdown = e => { mode = e.target === hd ? 'size' : 'move'; const p = pt(e); sx = p.x; sy = p.y; o = { ...r }; box.setPointerCapture(e.pointerId); e.preventDefault(); };
  box.onpointermove = e => { if (!mode) return; const p = pt(e), dx = p.x - sx, dy = p.y - sy; if (mode === 'move') { r.x = Math.min(1 - o.w, Math.max(0, o.x + dx)); r.y = Math.min(1 - o.h, Math.max(0, o.y + dy)); } else { r.w = Math.min(1 - o.x, Math.max(0.05, o.w + dx)); r.h = Math.min(1 - o.y, Math.max(0.03, o.h + dy)); } draw(); };
  box.onpointerup = () => { mode = null; }; $('#cReset', el).onclick = () => { r = { x: 0, y: 0, w: 1, h: 1 }; draw(); }; $('#cNo', el).onclick = close; $('#cOk', el).onclick = () => { it.crop = r.w > 0.98 && r.h > 0.98 ? null : r; it.th = thumb(it.crop ? E.cropCanvas(it.canvas, it.crop) : it.canvas); close(); page(C); };
}
async function webcam() {
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } } }); } catch (e) { return toast('Camera not available: ' + (e.message || e.name)); }
  const { el, close } = C.modal(`<div class="eyebrow">WEBCAM</div><h2>Capture a page</h2><video id="wv" playsinline autoplay muted style="width:100%;border-radius:14px;background:#000"></video><div class="u-row" style="margin-top:10px"><button class="u-acc" id="wSnap">📸 Capture</button><button class="textbtn" id="wX">Close</button></div>`); const v = $('#wv', el); v.srcObject = stream;
  const stop = () => { stream.getTracks().forEach(t => t.stop()); close(); }; $('#wX', el).onclick = stop;
  $('#wSnap', el).onclick = () => { const cv = E.toCanvas(v); items.push({ name: 'webcam', canvas: cv, th: thumb(cv) }); toast('Captured ✓ — capture more or close'); page(C); };
}
document.addEventListener('paste', e => { if (!document.getElementById('ocDrop')) return; const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addFiles(fs); } });
