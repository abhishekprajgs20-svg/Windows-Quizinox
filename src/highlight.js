// Explanation highlighter (v3.9): a marker pen for the explanation text in quizzes. Pick a colour (or the eraser), select any words in an explanation and they are
// highlighted and saved with that question — they come back the next time you see the question, in any quiz. On/off and the colour are remembered across questions and quizzes.
const COLORS = [['#ffe45e', 'Yellow'], ['#7dffb4', 'Green'], ['#ff9ad5', 'Pink'], ['#7cc4ff', 'Blue'], ['#ffb066', 'Orange']];
let ctx = null, installed = false, timer = 0, last = '';
export const hlKey = text => { let h = 5381; const t = String(text || '').toLowerCase().replace(/\s+/g, ' ').trim(); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return 'q' + (h >>> 0).toString(36); };
const cfg = () => (ctx.db.settings.hl ||= { on: false, color: 0 });
const store = () => (ctx.db.highlights ||= {});
const skip = n => n.parentElement?.closest('.ml-tag,.ls-btn,[data-nolisten]');
function textNodes(el) { const out = []; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, pos = 0; while ((n = w.nextNode())) { if (skip(n)) continue; out.push({ n, s: pos, e: pos + n.data.length }); pos += n.data.length; } return out; }
const unwrap = el => { el.querySelectorAll('mark.hl').forEach(m => { m.replaceWith(...m.childNodes); }); el.normalize(); };
function paint(el) {
  unwrap(el); const q = el.dataset.hlQ, lang = el.dataset.hlLang || 'orig', list = store()[q]?.[lang] || []; if (!list.length) return;
  list.forEach(([s, e, c], idx) => {
    for (const t of textNodes(el)) { const a = Math.max(s, t.s), b = Math.min(e, t.e); if (a >= b) continue; const r = document.createRange(); r.setStart(t.n, a - t.s); r.setEnd(t.n, b - t.s); const m = document.createElement('mark'); m.className = 'hl'; m.style.setProperty('--hl', COLORS[c]?.[0] || COLORS[0][0]); m.dataset.i = idx; try { r.surroundContents(m); } catch { /* range crossed an element boundary */ } }
  });
}
function mutate(el, s, e, color) { // color: index, or -1 = eraser
  const st = store(), q = el.dataset.hlQ, lang = el.dataset.hlLang || 'orig'; const entry = (st[q] ||= {}); let list = (entry[lang] ||= []); const out = [];
  for (const [a, b, c] of list) { if (b <= s || a >= e) out.push([a, b, c]); else { if (a < s) out.push([a, s, c]); if (b > e) out.push([e, b, c]); } }
  if (color >= 0) out.push([s, e, color]); out.sort((x, y) => x[0] - y[0]);
  const merged = []; for (const x of out) { const l = merged[merged.length - 1]; if (l && l[2] === x[2] && l[1] >= x[0]) l[1] = Math.max(l[1], x[1]); else merged.push(x); }
  if (merged.length) entry[lang] = merged; else { delete entry[lang]; if (!Object.keys(entry).length) delete st[q]; } ctx.save();
}
function applySelection() {
  const c = cfg(); if (!c.on) return; const sel = window.getSelection?.(); if (!sel || sel.isCollapsed || !sel.rangeCount) return; const range = sel.getRangeAt(0); let did = false;
  document.querySelectorAll('.explanation-text[data-hl-q]').forEach(el => {
    if (!range.intersectsNode(el)) return; const nodes = textNodes(el); if (!nodes.length) return; const total = nodes[nodes.length - 1].e;
    const pos = (container, off, atStart) => {
      if (!el.contains(container)) return atStart ? 0 : total;
      const t0 = nodes.find(t => t.n === container); if (t0) return t0.s + Math.min(off, t0.n.data.length);
      const probe = document.createRange(); probe.setStart(container, off); probe.collapse(true);
      for (const t of nodes) { const ns = document.createRange(); ns.setStart(t.n, 0); ns.collapse(true); if (probe.compareBoundaryPoints(Range.START_TO_START, ns) <= 0) return t.s; }
      return total;
    };
    let s = pos(range.startContainer, range.startOffset, true), e = pos(range.endContainer, range.endOffset, false); if (e < s) [s, e] = [e, s]; if (e - s < 1) return;
    mutate(el, s, e, c.color === -1 ? -1 : c.color); paint(el); did = true;
  });
  if (did) { sel.removeAllRanges(); last = ''; }
}
function bar() {
  const el = document.getElementById('hlBar'); if (!el) return; const c = cfg();
  el.innerHTML = `<button type="button" class="textbtn hl-toggle ${c.on ? 'on' : ''}" id="hlToggle" title="Highlighter: select words in the explanation to mark them">🖍 Highlighter: ${c.on ? 'ON' : 'OFF'}</button>${c.on ? `<span class="hl-colors">${COLORS.map(([col, name], i) => `<button type="button" class="hl-dot ${c.color === i ? 'sel' : ''}" data-hc="${i}" title="${name}" style="background:${col}"></button>`).join('')}<button type="button" class="hl-dot hl-erase ${c.color === -1 ? 'sel' : ''}" data-hc="-1" title="Eraser — select highlighted words, or tap a highlight, to remove it">⌫</button><button type="button" class="textbtn" id="hlClear" title="Remove all highlights in this explanation">Clear all</button></span><span class="hl-hint">Select words in the explanation${'ontouchstart' in window ? ' (long-press, then drag; wait a moment)' : ''}</span>` : ''}`;
  el.querySelector('#hlToggle').onclick = () => { c.on = !c.on; ctx.save(); bar(); };
  el.querySelectorAll('[data-hc]').forEach(b => b.onclick = () => { c.color = +b.dataset.hc; ctx.save(); bar(); });
  el.querySelector('#hlClear')?.addEventListener('click', () => { const els = [...document.querySelectorAll('.explanation-text[data-hl-q]')]; els.forEach(x => { const q = x.dataset.hlQ; delete store()[q]; unwrap(x); }); ctx.save(); });
}
/** Call after each question screen is drawn: paints saved highlights and (re)draws the toolbar. */
export function hlRefresh() { if (!ctx) return; document.querySelectorAll('.explanation-text[data-hl-q]').forEach(paint); bar(); }
export function hlInit(c) {
  ctx = c; if (installed) return; installed = true;
  document.addEventListener('mouseup', e => { if (!cfg().on || e.target.closest?.('#hlBar')) return; setTimeout(applySelection, 10); });
  document.addEventListener('selectionchange', () => { if (!cfg().on || !('ontouchstart' in window)) return; const s = String(window.getSelection?.() || ''); if (s === last) return; last = s; clearTimeout(timer); if (s.trim().length > 1) timer = setTimeout(applySelection, 1100); });
  document.addEventListener('click', e => { const m = e.target.closest?.('mark.hl'); if (!m || !cfg().on || cfg().color !== -1) return; const el = m.closest('.explanation-text'), list = store()[el.dataset.hlQ]?.[el.dataset.hlLang || 'orig']; const it = list?.[+m.dataset.i]; if (it) { mutate(el, it[0], it[1], -1); paint(el); } });
}
