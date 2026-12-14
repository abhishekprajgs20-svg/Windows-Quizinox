// Map Practice (v3.7): India (states & UTs) and World (countries) as light, zoomable SVG maps — explore, "find it on the map", "what is highlighted?" (4 options),
// your own places (drop pins with notes, group them, quiz yourself on them), weak-spot practice, progress colours and quiz history. Works offline.
// Map outlines: svg-maps (CC BY 4.0) — shapes are illustrative, not an authority on borders; the India outline predates the 2019/2020 UT changes (Ladakh is inside J&K there).
import { C, setC, esc, $, $$, S, save, uid, head, ui, toast, download } from './core.js';
const D = () => S('map', { pins: [], stats: {}, notes: {}, hist: [] });
const CACHE = {}; const load = async w => (CACHE[w] ||= (await (w === 'india' ? import('@svg-maps/india') : import('@svg-maps/world'))).default);
const LISTS = {
  india: { North: 'jk hp pb hr dl ch ut rj up', South: 'ap tg ka kl tn py ld', East: 'br jh or wb', West: 'gj mh ga dn dd', Central: 'mp ct', 'North-East': 'ar as mn ml mz nl sk tr', Islands: 'an ld', 'Union Territories': 'an ch dn dd dl jk ld py' },
  world: {
    Asia: 'ae af am az bd bh bn bt cn cy ge hk id il in iq ir jo jp kg kh kp kr kw kz la lb lk mm mn mo mv my np om ph pk ps qa sa sg sy th tj tl tm tr tw uz vn ye',
    Europe: 'ad al at ax ba be bg by ch cz de dk ee es fi fo fr gb gg gi gr hr hu ie im is it je li lt lu lv mc md me mk mt nl no pl pt ro rs ru se si sj sk sm ua va xk',
    Africa: 'ao bf bi bj bw cd cf cg ci cm cv dj dz eg eh er et ga gh gm gn go gq gw ju ke km lr ls ly ma mg ml mr mu mw mz na ne ng re rw sc sd sh sl sn so ss st sz td tg tn tz ug yt za zm zw',
    'North America': 'ag ai aw bb bl bm bq bs bz ca cr cu cw dm do gd gl gp gt hn ht jm kn ky lc mf mq ms mx ni pa pm pr sv sx tc tt us vc vg vi',
    'South America': 'ar bo br cl co ec fk gf gs gy pe py sr uy ve', Oceania: 'as au ck fj fm gu ki mh mp nc nf nr nu nz pf pg pn pw sb tk to tv vu wf ws'
  }
};
const TINY = new Set('ad ai as aw ax bl bm bq bv cc ck cw cx fk fm fo gg gi gp gs gu hk hm im io je ky kn lc li mc mf mh mo mp mq ms nc nf nr nu pf pm pn pr re sh sj sm sx tc tf tk tv va vc vg vi wf yt ws to ki mv sg mt km sc st cv um'.split(' '));
let st = { map: 'india', mode: 'explore', group: '', n: 10, tiny: false, prog: false, q: null, sel: null, add: false };
let data = null, svg = null, vb = null, vb0 = null, bb = {}, anim = 0;
const sh = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const nm = id => data.locations.find(l => l.id === id)?.name || id;
const key = id => `${st.map}:${id}`;
const pins = () => D().pins.filter(p => p.map === st.map);
function poolIds() {
  let ids = data.locations.map(l => l.id); const g = st.group; if (g && LISTS[st.map][g]) { const s = new Set(LISTS[st.map][g].split(' ')); ids = ids.filter(i => s.has(i)); }
  if (st.map === 'world' && !st.tiny) ids = ids.filter(i => !TINY.has(i) && !i.includes('-')); return ids;
}
/* ---------------- page ---------------- */
export async function page(ctx) {
  setC(ctx); ui('<div class="u-sub" style="padding:30px;text-align:center">Loading the map…</div>'); data = await load(st.map); st.q = null; st.sel = null; st.add = false;
  const g = st.map === 'india' ? '' : '';
  ui(head('MAP PRACTICE', 'Maps — learn, locate, quiz', 'Explore India and the world, find places on the map, identify highlighted regions, and add your own places to practise. Scroll / pinch to zoom, drag to move.', `<div class="u-tabs" style="margin:0"><button data-mp="india" class="${st.map === 'india' ? 'on' : ''}">🇮🇳 India</button><button data-mp="world" class="${st.map === 'world' ? 'on' : ''}">🌍 World</button></div>`) +
   `<div id="mpMode" class="u-tabs"></div><div id="mpOpt" class="u-glass"></div><div class="mp-wrap"><div id="mpStage" class="mp-stage"><svg id="mpSvg" viewBox="${data.viewBox}" xmlns="http://www.w3.org/2000/svg"><g id="mpG">${data.locations.map(l => `<path class="rg" data-id="${l.id}" d="${l.path}"/>`).join('')}</g><g id="mpPins"></g></svg><div class="mp-zoom"><button id="mpIn">＋</button><button id="mpOut">－</button><button id="mpRe" title="Reset view">⌂</button></div></div><div id="mpSide" class="mp-side"></div></div><div id="mpFoot" class="u-sub" style="margin-top:8px">Outlines: svg-maps (CC BY 4.0). Shapes are illustrative; they are not an authority on borders${st.map === 'india' ? ' — this India outline predates the creation of Ladakh as a separate UT, and shows Dadra &amp; Nagar Haveli and Daman &amp; Diu separately' : ''}.</div>`);
  svg = $('#mpSvg'); const p = svg.viewBox.baseVal; vb0 = { x: p.x, y: p.y, w: p.width, h: p.height }; vb = { ...vb0 }; bb = {};
  $$('[data-mp]').forEach(b => b.onclick = () => { st.map = b.dataset.mp; st.group = ''; st.mode = 'explore'; page(C); });
  wireStage(); drawMode(); drawOpt(); drawPins(); paintProgress(); drawSide();
}
const MODES = [['explore', '🔍 Explore'], ['locate', '🎯 Find it'], ['identify', '❓ What is this?'], ['mine', '📍 My places'], ['weak', '🔁 Weak spots']];
function drawMode() { const el = $('#mpMode'); el.innerHTML = MODES.map(([k, l]) => `<button data-m="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join(''); $$('[data-m]', el).forEach(b => b.onclick = () => { st.mode = b.dataset.m; st.q = null; st.add = false; clearMarks(); drawMode(); drawOpt(); drawSide(); if (['locate', 'identify', 'weak'].includes(st.mode)) startQuiz(st.mode === 'weak' ? 'weak' : st.mode); }); }
function drawOpt() {
  const el = $('#mpOpt'), g = Object.keys(LISTS[st.map]);
  el.innerHTML = `<div class="u-form"><label>Region group<select class="u-in" id="mpG1"><option value="">${st.map === 'india' ? 'All states & UTs' : 'All countries'}</option>${g.map(x => `<option ${st.group === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Questions<select class="u-in" id="mpN">${[5, 10, 20, 30, 0].map(n => `<option value="${n}" ${st.n === n ? 'selected' : ''}>${n || 'All'}</option>`).join('')}</select></label></div><div class="u-row" style="margin-top:6px">${st.map === 'world' ? `<label class="ocr-chk"><input type="checkbox" id="mpTiny" ${st.tiny ? 'checked' : ''}/> Include tiny countries &amp; territories (zoom in to tap them)</label>` : ''}<label class="ocr-chk"><input type="checkbox" id="mpProg" ${st.prog ? 'checked' : ''}/> Show my progress colours</label></div>`;
  $('#mpG1').onchange = e => { st.group = e.target.value; focusGroup(); if (st.q) startQuiz(st.q.kind); }; $('#mpN').onchange = e => { st.n = +e.target.value; }; $('#mpTiny')?.addEventListener('change', e => { st.tiny = e.target.checked; }); $('#mpProg').onchange = e => { st.prog = e.target.checked; paintProgress(); };
}
function focusGroup() { const ids = st.group ? LISTS[st.map][st.group].split(' ') : null; if (!ids) return flyTo(vb0); fitIds(ids); }
/* ---------------- svg helpers ---------------- */
function box(id) { if (bb[id]) return bb[id]; const el = svg.querySelector(`#mpG [data-id="${id}"]`); if (!el) return null; try { const b = el.getBBox(); bb[id] = { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; } catch { bb[id] = null; } return bb[id]; }
function fitIds(ids, pad = 0.18, minW = 0) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const id of ids) { const b = box(id); if (!b) continue; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); } if (x0 > x1) return; const r = svg.getBoundingClientRect(), asp = r.width / Math.max(1, r.height); let w = (x1 - x0) * (1 + pad * 2), h = (y1 - y0) * (1 + pad * 2); w = Math.max(w, minW || vb0.w / 14); if (w / h < asp) w = h * asp; else h = w / asp; flyTo({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h }); }
function setVB(v) { v.w = Math.min(Math.max(v.w, vb0.w / 40), vb0.w * 1.05); const r = svg.getBoundingClientRect(); v.h = v.w * (r.height / Math.max(1, r.width)); vb = v; svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); sizePins(); }
function flyTo(t) { cancelAnimationFrame(anim); const s = { ...vb }, t0 = performance.now(); const step = now => { const k = Math.min(1, (now - t0) / 320), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; setVB({ x: s.x + (t.x - s.x) * e, y: s.y + (t.y - s.y) * e, w: s.w + (t.w - s.w) * e, h: 0 }); if (k < 1) anim = requestAnimationFrame(step); }; anim = requestAnimationFrame(step); }
const toSvg = (cx, cy) => { const r = svg.getBoundingClientRect(); return { x: vb.x + (cx - r.left) / r.width * vb.w, y: vb.y + (cy - r.top) / r.height * vb.h }; };
function wireStage() {
  const stage = $('#mpStage'), ptrs = new Map(); let moved = 0, last = null, pd = 0;
  stage.onwheel = e => { e.preventDefault(); const f = e.deltaY < 0 ? 0.85 : 1.18, p = toSvg(e.clientX, e.clientY); cancelAnimationFrame(anim); setVB({ x: p.x - (p.x - vb.x) * f, y: p.y - (p.y - vb.y) * f, w: vb.w * f, h: 0 }); };
  stage.onpointerdown = e => { if (e.target.closest('.mp-zoom')) return; stage.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; last = { x: e.clientX, y: e.clientY }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pd = Math.hypot(a.x - b.x, a.y - b.y); } };
  stage.onpointermove = e => { if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); const r = svg.getBoundingClientRect();
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pd) { const f = pd / d, p = toSvg((a.x + b.x) / 2, (a.y + b.y) / 2); cancelAnimationFrame(anim); setVB({ x: p.x - (p.x - vb.x) * f, y: p.y - (p.y - vb.y) * f, w: vb.w * f, h: 0 }); } pd = d; moved = 99; return; }
    const dx = e.clientX - last.x, dy = e.clientY - last.y; moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) { cancelAnimationFrame(anim); setVB({ x: vb.x - dx * vb.w / r.width, y: vb.y - dy * vb.h / r.height, w: vb.w, h: 0 }); stage.classList.add('drag'); } last = { x: e.clientX, y: e.clientY }; };
  stage.onpointerup = e => { const was = ptrs.size; ptrs.delete(e.pointerId); stage.classList.remove('drag'); if (was === 1 && moved <= 8) click(e); if (ptrs.size < 2) pd = 0; };
  stage.onpointercancel = e => { ptrs.delete(e.pointerId); stage.classList.remove('drag'); };
  const z = f => { const c = { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 }; setVB({ x: c.x - (c.x - vb.x) * f, y: c.y - (c.y - vb.y) * f, w: vb.w * f, h: 0 }); }; $('#mpIn').onclick = () => z(0.7); $('#mpOut').onclick = () => z(1.4); $('#mpRe').onclick = () => flyTo(vb0);
  window.addEventListener('resize', () => { if (svg?.isConnected) setVB({ ...vb }); }, { passive: true });
}
/* ---------------- pins ---------------- */
function sizePins() { const r = svg?.getBoundingClientRect(); if (!r?.width) return; const k = vb.w / r.width; $$('#mpPins .pin').forEach(g => { const x = +g.dataset.x, y = +g.dataset.y; g.setAttribute('transform', `translate(${x} ${y}) scale(${k})`); }); }
function drawPins() {
  const g = $('#mpPins'), q = st.q; let list = pins();
  if (q && !q.over) { const sub = q.sub, id = q.ids[q.i]; if (sub === 'locate' || sub === 'identify') list = []; else if (sub === 'pinloc') list = q.done ? list.filter(p => p.id === id) : []; else if (sub === 'pinid') list = list.filter(p => p.id === id); }
  g.innerHTML = list.map(p => `<g class="pin ${st.sel === 'p:' + p.id ? 'on' : ''} ${q?.tgt === p.id ? 'tgt' : ''}" data-pin="${p.id}" data-x="${p.x}" data-y="${p.y}"><circle r="9" class="halo"/><circle r="5.5" class="dot" style="fill:${hue(p.group)}"/>${q && !q.over && !q.done ? '' : `<text y="-11" text-anchor="middle">${esc(p.name)}</text>`}</g>`).join(''); sizePins();
}
const hue = s => { let h = 0; for (const c of String(s || 'x')) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 85% 62%)`; };
function pinDlg(p, x, y) {
  const d = D(), groups = [...new Set(d.pins.map(q => q.group).filter(Boolean))];
  const { el, close } = C.modal(`<div class="eyebrow">${p ? 'EDIT' : 'NEW'} PLACE</div><h2>${p ? 'Edit place' : 'Add a place'}</h2><input class="u-in" id="pnN" placeholder="Name — e.g. Nathu La, Strait of Hormuz, Mawsynram" value="${esc(p?.name || '')}"/><input class="u-in" id="pnG" list="pnL" placeholder="Group (optional) — e.g. Passes, Ports, Rivers' mouths" value="${esc(p?.group || '')}" style="margin-top:8px"/><datalist id="pnL">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist><textarea class="u-in" id="pnT" rows="3" placeholder="Why it matters / facts to remember (optional)" style="margin-top:8px">${esc(p?.note || '')}</textarea><div class="u-row" style="margin-top:12px"><button class="u-acc" id="pnOk">Save</button>${p ? '<button class="textbtn" style="color:#ff9eac" id="pnDel">Delete</button>' : ''}<button class="textbtn" id="pnNo">Cancel</button></div>`);
  $('#pnNo', el).onclick = close; $('#pnDel', el)?.addEventListener('click', () => { d.pins = d.pins.filter(q => q.id !== p.id); save(); close(); st.sel = null; drawPins(); drawSide(); });
  $('#pnOk', el).onclick = () => { const name = $('#pnN', el).value.trim(); if (!name) return toast('Give the place a name'); const o = { name, group: $('#pnG', el).value.trim(), note: $('#pnT', el).value.trim() }; if (p) Object.assign(p, o); else { const n = { id: uid(), map: st.map, x: +x.toFixed(2), y: +y.toFixed(2), ...o }; d.pins.push(n); st.sel = 'p:' + n.id; } save(); close(); st.add = false; $('#mpStage').classList.remove('adding'); drawPins(); drawSide(); toast('Place saved ✓'); };
}
/* ---------------- clicking ---------------- */
function click(e) {
  const p = toSvg(e.clientX, e.clientY); const pinEl = e.target.closest?.('.pin'), rg = e.target.closest?.('.rg');
  if (st.add) return pinDlg(null, p.x, p.y);
  if (st.q && !st.q.over) { const q = st.q; if (q.done) return; if (q.sub === 'pinloc') return answerPinLoc(p); if (q.sub === 'locate') { if (rg) answerLocate(rg.dataset.id); } return; }
  if (pinEl) { st.sel = 'p:' + pinEl.dataset.pin; drawPins(); return drawSide(); }
  if (rg) { st.sel = rg.dataset.id; markSel(rg.dataset.id); drawSide(); } else { st.sel = null; markSel(null); drawSide(); }
}
const clearMarks = () => $$('#mpG .rg').forEach(r => { r.classList.remove('sel', 'ok', 'bad', 'tgt', 'dim'); }); 
function markSel(id) { $$('#mpG .sel').forEach(r => r.classList.remove('sel')); if (id) svg.querySelector(`#mpG [data-id="${id}"]`)?.classList.add('sel'); }
function paintProgress() { $$('#mpG .rg').forEach(r => { r.classList.remove('pg-g', 'pg-r', 'pg-n'); }); if (!st.prog) return; const s = D().stats; $$('#mpG .rg').forEach(r => { const x = s[key(r.dataset.id)]; r.classList.add(!x ? 'pg-n' : x.c >= x.w * 2 && x.c >= 2 ? 'pg-g' : x.w > x.c ? 'pg-r' : 'pg-n'); }); }
const record = (k, ok) => { const s = D().stats; const x = (s[k] ||= { c: 0, w: 0 }); ok ? x.c++ : x.w++; };
/* ---------------- quizzes ---------------- */
function startQuiz(kind) {
  const d = D(); let ids;
  if (kind === 'weak') { ids = poolIds().filter(i => { const x = d.stats[key(i)]; return x && x.w > x.c; }); if (!ids.length) { toast('No weak spots yet — take a quiz first'); st.mode = 'explore'; st.q = null; drawMode(); drawSide(); return; } }
  else if (kind === 'mine') ids = pins().filter(p => !st.group || p.group === st.group).map(p => p.id);
  else ids = poolIds();
  if (!ids.length) return toast(kind === 'mine' ? 'Add some places first' : 'No regions in this group');
  ids = sh(ids); if (st.n) ids = ids.slice(0, st.n);
  clearMarks(); st.sel = null; st.q = { kind, ids, i: 0, score: 0, wrong: [], done: false, streak: 0, best: 0, t0: Date.now() }; flyTo(vb0); showQ();
}
function opts(id, sub) {
  if (sub === 'pinid') { const others = pins().filter(p => p.id !== id).map(p => p.name); const fill = sh(poolIds().map(nm)); return sh([nameOfPin(id), ...sh(others).slice(0, 3), ...fill].filter((v, i, a) => a.indexOf(v) === i).slice(0, 4)); }
  const b = box(id), pool = poolIds().filter(i => i !== id); if (b) pool.sort((a, c) => { const A = box(a), B = box(c); return (A ? (A.cx - b.cx) ** 2 + (A.cy - b.cy) ** 2 : 1e9) - (B ? (B.cx - b.cx) ** 2 + (B.cy - b.cy) ** 2 : 1e9); });
  return sh([id, ...sh(pool.slice(0, 9)).slice(0, 3)]).map(nm);
}
const nameOfPin = id => D().pins.find(p => p.id === id)?.name || '';
function showQ() {
  const q = st.q; if (!q) return; const id = q.ids[q.i]; $$('#mpG .rg').forEach(r => r.classList.remove('ok', 'bad', 'tgt')); $$('#mpPins .you').forEach(n => n.remove()); q.opt = null; q.tgt = null; q.picked = null; q.msg = '';
  q.sub = q.kind === 'weak' ? (q.i % 2 ? 'locate' : 'identify') : q.kind === 'mine' ? (q.i % 2 ? 'pinid' : 'pinloc') : q.kind;
  if (q.sub === 'identify') { svg.querySelector(`#mpG [data-id="${id}"]`)?.classList.add('tgt'); const b = box(id); fitIds([id], 0.9, Math.max(vb0.w / 7, (b?.w || 0) * 2.6)); q.opt = opts(id, 'identify'); }
  else if (q.sub === 'locate') flyTo(vb0);
  else if (q.sub === 'pinid') { q.tgt = id; q.opt = opts(id, 'pinid'); const p = D().pins.find(x => x.id === id); if (p) flyTo({ x: p.x - vb0.w / 8, y: p.y - vb0.h / 8, w: vb0.w / 4, h: 0 }); }
  else if (q.sub === 'pinloc') flyTo(vb0);
  drawPins(); drawSide();
}
function finishQ(ok, extra) { const q = st.q; q.done = true; q.msg = extra; drawPins(); record(q.sub === 'pinid' || q.sub === 'pinloc' ? 'pin:' + q.ids[q.i] : key(q.ids[q.i]), ok); if (ok) { q.score++; q.streak++; q.best = Math.max(q.best, q.streak); } else { q.streak = 0; q.wrong.push(q.ids[q.i]); } save(); paintProgress(); drawSide(); }
function answerLocate(id) { const q = st.q, tgt = q.ids[q.i]; const el = svg.querySelector(`#mpG [data-id="${id}"]`), te = svg.querySelector(`#mpG [data-id="${tgt}"]`); const ok = id === tgt; te?.classList.add('ok'); if (!ok) el?.classList.add('bad'); if (!ok) fitIds([tgt, id], 0.4); finishQ(ok, ok ? 'Correct!' : `That is ${nm(id)}. ${nm(tgt)} is shown in green.`); }
function answerPinLoc(p) { const q = st.q, pin = D().pins.find(x => x.id === q.ids[q.i]); if (!pin) return; const d = Math.hypot(p.x - pin.x, p.y - pin.y), ok = d <= vb0.w * 0.04; q.tgt = pin.id; finishQ(ok, ok ? 'Spot on!' : `Not quite — ${pin.name} is where the pin is shown.`); $('#mpPins').insertAdjacentHTML('beforeend', `<circle class="you ${ok ? 'ok' : 'bad'}" cx="${p.x}" cy="${p.y}" r="${vb.w / 120}"/>`); }
function pick(i) { const q = st.q; if (!q || q.done || !q.opt) return; const id = q.ids[q.i]; const correct = q.sub === 'pinid' ? nameOfPin(id) : nm(id); const ok = q.opt[i] === correct; q.picked = i; finishQ(ok, ok ? 'Correct!' : `It is ${correct}.`); }
function nextQ() { const q = st.q; q.i++; q.done = false; if (q.i >= q.ids.length) return finishQuiz(); showQ(); }
function finishQuiz() { const q = st.q; q.over = true; clearMarks(); drawPins(); const h = D().hist; h.unshift({ at: Date.now(), map: st.map, kind: q.kind, group: st.group, score: q.score, n: q.ids.length, secs: Math.round((Date.now() - q.t0) / 1000) }); h.length = Math.min(h.length, 40); save(); flyTo(vb0); drawSide(); }
/* ---------------- side panel ---------------- */
function drawSide() {
  const el = $('#mpSide'), d = D(), q = st.q;
  if (q && !q.over) { const id = q.ids[q.i], sub = q.sub, ps = D().pins.find(x => x.id === id); const label = sub === 'locate' ? `Find <b>${esc(nm(id))}</b> on the map` : sub === 'pinloc' ? `Tap where <b>${esc(ps?.name || '')}</b> is` : sub === 'pinid' ? 'What is this place?' : 'Which region is highlighted?';
    el.innerHTML = `<div class="u-glass mp-q"><div class="u-row" style="justify-content:space-between"><span class="u-sub">Question ${q.i + 1} / ${q.ids.length}</span><span class="u-sub">✓ ${q.score}${q.streak > 1 ? ` · 🔥 ${q.streak}` : ''}</span></div><div class="mp-prompt" data-listen>${label}</div>${q.opt ? `<div class="mp-opts">${q.opt.map((o, i) => `<button class="mp-opt ${q.done ? (o === (sub === 'pinid' ? nameOfPin(id) : nm(id)) ? 'ok' : i === q.picked ? 'bad' : '') : ''}" data-o="${i}" ${q.done ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>` : ''}${q.done ? `<div class="mp-fb ${q.msg?.startsWith('Correct') || q.msg?.startsWith('Spot') ? 'ok' : 'bad'}">${esc(q.msg || '')}</div>${ps?.note && (sub === 'pinid' || sub === 'pinloc') ? `<div class="u-sub">${esc(ps.note)}</div>` : ''}<button class="u-acc" id="mpNext">${q.i + 1 >= q.ids.length ? 'See result' : 'Next →'}</button>` : ''}<button class="textbtn" id="mpQuit">Quit quiz</button></div>`;
    $$('[data-o]', el).forEach(b => b.onclick = () => pick(+b.dataset.o)); $('#mpNext', el)?.addEventListener('click', nextQ); $('#mpQuit', el).onclick = () => { st.q = null; clearMarks(); drawPins(); flyTo(vb0); drawSide(); }; return;
  }
  if (q?.over) { const pct = Math.round(q.score / q.ids.length * 100); el.innerHTML = `<div class="u-glass mp-q"><h3>${pct >= 80 ? '🏆' : pct >= 50 ? '👍' : '💪'} ${q.score} / ${q.ids.length} (${pct}%)</h3><div class="u-sub">Best streak ${q.best} · ${Math.round((Date.now() - q.t0) / 1000)} s</div>${q.wrong.length ? `<h5>Review these</h5><div class="mp-wr">${q.wrong.map(i => `<button class="mini" data-see="${i}">${esc(q.kind === 'mine' ? nameOfPin(i) : nm(i))}</button>`).join('')}</div>` : '<div class="u-sub">Perfect round!</div>'}<div class="u-row" style="margin-top:10px">${q.wrong.length ? '<button class="u-acc" id="mpRetry">↻ Retry the missed ones</button>' : ''}<button class="secondary" id="mpAgain">New quiz</button><button class="textbtn" id="mpDone">Close</button></div></div>`;
    $$('[data-see]', el).forEach(b => b.onclick = () => { clearMarks(); if (q.kind === 'mine') { const p = D().pins.find(x => x.id === b.dataset.see); if (p) flyTo({ x: p.x - vb0.w / 10, y: p.y - vb0.h / 10, w: vb0.w / 5, h: 0 }); } else { svg.querySelector(`#mpG [data-id="${b.dataset.see}"]`)?.classList.add('tgt'); fitIds([b.dataset.see], 0.9, vb0.w / 7); } });
    $('#mpRetry', el)?.addEventListener('click', () => { const w = q.wrong.slice(); const k = q.kind; st.q = { kind: k, ids: sh(w), i: 0, score: 0, wrong: [], done: false, streak: 0, best: 0, t0: Date.now() }; clearMarks(); showQ(); }); $('#mpAgain', el).onclick = () => startQuiz(q.kind); $('#mpDone', el).onclick = () => { st.q = null; st.mode = 'explore'; clearMarks(); drawMode(); drawPins(); drawSide(); }; return;
  }
  if (st.mode === 'locate' || st.mode === 'identify' || st.mode === 'weak') { el.innerHTML = `<div class="u-glass"><button class="u-acc" id="mpGo">▶ Start ${st.mode === 'weak' ? 'weak-spot practice' : st.mode === 'locate' ? '“Find it” quiz' : '“What is this?” quiz'}</button><div class="u-sub" style="margin-top:6px">${st.mode === 'locate' ? 'You are given a name — tap the right place on the map.' : st.mode === 'identify' ? 'A region is highlighted — choose its name from 4 options.' : 'Practises only the places you have got wrong more often than right.'}</div></div>${histHtml()}`; $('#mpGo', el).onclick = () => startQuiz(st.mode === 'weak' ? 'weak' : st.mode); return; }
  if (st.mode === 'mine') { const ps = pins(), groups = [...new Set(ps.map(p => p.group).filter(Boolean))]; el.innerHTML = `<div class="u-glass"><div class="u-row"><button class="u-acc" id="mpAddP">＋ Add a place</button><button class="secondary" id="mpQP" ${ps.length ? '' : 'disabled'}>▶ Quiz my places (${ps.length})</button></div><div class="u-sub" style="margin-top:6px">${st.add ? '<b>Tap the map where the place is…</b>' : 'Add rivers\' mouths, passes, ports, battle sites — anything. Quizzes alternate “tap where it is” and “what is this?”.'}</div>${groups.length ? `<div class="nw-chips" style="margin-top:6px"><button class="${!st.group ? 'on' : ''}" data-pg="">All</button>${groups.map(g => `<button class="${st.group === g ? 'on' : ''}" data-pg="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}</div>${ps.length ? `<div class="u-glass mp-list">${ps.filter(p => !st.group || p.group === st.group).map(p => `<div class="mp-pl ${st.sel === 'p:' + p.id ? 'on' : ''}" data-pl="${p.id}"><span class="mp-sw" style="background:${hue(p.group)}"></span><div><b>${esc(p.name)}</b><div class="u-sub">${esc(p.group || 'No group')}${p.note ? ' · ' + esc(p.note.slice(0, 60)) : ''}</div></div><button class="mini" data-pe="${p.id}">✎</button></div>`).join('')}<div class="u-row" style="margin-top:8px"><button class="mini" id="mpExp">⬇ Export my places</button><button class="mini" id="mpImp">⬆ Import</button></div></div>` : `<div class="u-glass"><div class="u-sub">No places on this map yet. <button class="mini" id="mpImp">⬆ Import places</button></div></div>`}`;
    $('#mpAddP', el).onclick = () => { st.add = !st.add; $('#mpStage').classList.toggle('adding', st.add); drawSide(); }; $('#mpQP', el)?.addEventListener('click', () => { st.mode = 'mine'; startQuiz('mine'); }); $$('[data-pg]', el).forEach(b => b.onclick = () => { st.group = b.dataset.pg; drawSide(); });
    $$('[data-pl]', el).forEach(r => r.onclick = ev => { if (ev.target.closest('[data-pe]')) return; st.sel = 'p:' + r.dataset.pl; const p = D().pins.find(x => x.id === r.dataset.pl); drawPins(); if (p) flyTo({ x: p.x - vb.w * 0.35, y: p.y - vb.h * 0.35, w: Math.min(vb.w, vb0.w / 3), h: 0 }); drawSide(); }); $$('[data-pe]', el).forEach(b => b.onclick = () => pinDlg(D().pins.find(x => x.id === b.dataset.pe)));
    $('#mpExp', el)?.addEventListener('click', () => download('my-map-places.json', JSON.stringify(D().pins, null, 1), 'application/json')); $('#mpImp', el)?.addEventListener('click', () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { const a = JSON.parse(await i.files[0].text()); const d2 = D(); let n = 0; for (const p of a) if (p && p.name && isFinite(p.x) && isFinite(p.y) && !d2.pins.some(z => z.name === p.name && z.map === p.map)) { d2.pins.push({ id: uid(), map: p.map || st.map, x: +p.x, y: +p.y, name: String(p.name), group: p.group || '', note: p.note || '' }); n++; } save(); toast(`${n} places imported ✓`); drawPins(); drawSide(); } catch { toast('That file is not a places file'); } }; i.click(); }); return; }
  // explore
  const sel = st.sel; let body = '';
  if (sel?.startsWith('p:')) { const p = d.pins.find(x => x.id === sel.slice(2)); if (p) body = `<h3>📍 ${esc(p.name)}</h3><div class="u-sub">${esc(p.group || 'My place')}</div>${p.note ? `<div data-listen>${esc(p.note)}</div>` : ''}<div class="u-row" style="margin-top:8px"><button class="mini" id="mpPE">✎ Edit</button></div>`; }
  else if (sel) { const x = d.stats[key(sel)] || { c: 0, w: 0 }; body = `<h3 data-listen>${esc(nm(sel))}</h3><div class="u-sub">${x.c + x.w ? `Practice: ${x.c} right · ${x.w} wrong` : 'Not practised yet'}</div><textarea class="u-in" id="mpNote" rows="3" placeholder="Your own notes — capital, rivers, facts to remember…">${esc(d.notes[key(sel)] || '')}</textarea><div class="u-row" style="margin-top:8px"><button class="mini" id="mpZ">🔎 Zoom here</button></div>`; }
  el.innerHTML = `<div class="u-glass">${body || '<div class="u-sub">Tap a region to see its name and add your own notes. Use the modes above to practise.</div>'}</div>${histHtml()}`;
  $('#mpNote', el)?.addEventListener('change', e => { const v = e.target.value.trim(); if (v) d.notes[key(sel)] = v; else delete d.notes[key(sel)]; save(); toast('Note saved ✓'); }); $('#mpZ', el)?.addEventListener('click', () => fitIds([sel], 0.9, vb0.w / 7)); $('#mpPE', el)?.addEventListener('click', () => pinDlg(d.pins.find(x => x.id === sel.slice(2))));
}
function histHtml() { const h = D().hist.filter(x => x.map === st.map).slice(0, 4); return h.length ? `<div class="u-glass"><h5>Recent quizzes</h5>${h.map(x => `<div class="u-sub">${new Date(x.at).toLocaleDateString()} · ${x.kind === 'locate' ? 'Find it' : x.kind === 'identify' ? 'What is this?' : x.kind === 'weak' ? 'Weak spots' : 'My places'}${x.group ? ' · ' + esc(x.group) : ''} — <b>${x.score}/${x.n}</b></div>`).join('')}</div>` : ''; }
