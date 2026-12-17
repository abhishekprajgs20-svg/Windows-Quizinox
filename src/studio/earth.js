// Earth map (v3.8): a real, zoomable world map with satellite imagery (Esri World Imagery — the same kind of view as Google Earth), terrain and street layers.
// Save your own places with notes, search any place, quiz yourself (find it / what is this?) on your places or built-in sets, and jump to Google Earth / Google Maps.
// Google Earth itself cannot be embedded in other apps, so each place has an "Open in Google Earth" button instead. Needs internet for map pictures.
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { C, setC, esc, $, $$, S, save, uid, head, ui, toast, download } from './core.js';
import { INDIA_CAPITALS, WORLD_CAPITALS } from './earthdata.js';
const D = () => S('earth', { places: [], stats: {}, hist: [], base: 'sat', labels: true, tol: 150, set: 'mine', n: 10 });
const BASES = {
  sat: { name: '🛰 Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', max: 18, att: 'Imagery © Esri, Maxar, Earthstar Geographics' },
  topo: { name: '⛰ Terrain', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', max: 18, att: 'Map © Esri', labels: true },
  osm: { name: '🗺 Streets', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19, att: '© OpenStreetMap contributors', labels: true },
  gray: { name: '◻ Plain (no names)', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', max: 16, att: 'Map © Esri' }
};
const LABELS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
const SETS = () => ({ mine: { name: 'My places', list: D().places }, india: { name: 'India — state capitals', list: INDIA_CAPITALS }, world: { name: 'World capitals', list: WORLD_CAPITALS } });
let map = null, baseL = null, labL = null, pinL = null, quizL = null;
let st = { mode: 'explore', add: false, q: null, sel: null, res: [] };
const sh = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fly = (ll, z, o) => { try { const sz = map.getSize(); if (sz.x > 10 && sz.y > 10) map.flyTo(ll, z, o); else map.setView(ll, z); } catch { try { map.setView(ll, z); } catch { /* map not ready */ } } };
const gEarth = p => `https://earth.google.com/web/@${p.lat},${p.lng},0a,${p.alt || 9000}d,35y,0h,0t,0r`;
const gMaps = p => `https://www.google.com/maps/@?api=1&map_action=map&center=${p.lat},${p.lng}&zoom=${p.z || 9}&basemap=satellite`;
export async function page(ctx) {
  setC(ctx); const d = D(); if (map) { try { map.remove(); } catch { /* */ } map = null; }
  st = { mode: 'explore', add: false, q: null, sel: null, res: [] };
  ui(head('MAP PRACTICE · EARTH', 'Earth map — explore, save places, practise', 'Real satellite imagery you can zoom to street level. Save your own places with notes, search anywhere, and quiz yourself. Each place can be opened in Google Earth or Google Maps.', '<div class="u-tabs" style="margin:0"><button class="on">🌍 Earth (online)</button><button id="eOut">🗺 Outline maps (offline)</button></div>') +
   `<div id="eMode" class="u-tabs"></div><div class="mp-wrap"><div class="mp-stage" style="touch-action:auto;cursor:auto"><div id="eMap" style="width:100%;height:100%"></div><div id="eOff" class="earth-off" hidden>No internet — map pictures cannot load. The <b>Outline maps</b> tab works offline.</div></div><div id="eSide" class="mp-side"></div></div><div class="u-sub" style="margin-top:6px">Imagery © Esri and partners · streets © OpenStreetMap contributors. Boundaries and names on imagery are illustrative.</div>`);
  $('#eOut').onclick = async () => { const m = await import('./maps.js'); m.page(C); };
  map = L.map('eMap', { attributionControl: false, zoomControl: true, worldCopyJump: true, minZoom: 2, maxZoom: 18, zoomSnap: 0.5 }).setView([22, 79], 4); L.control.attribution({ prefix: false }).addTo(map); pinL = L.layerGroup().addTo(map); quizL = L.layerGroup().addTo(map);
  setBase(d.base); map.on('click', onClick); window.addEventListener('offline', () => { $('#eOff') && ($('#eOff').hidden = false); }); if (navigator.onLine === false) $('#eOff').hidden = false;
  setTimeout(() => map.invalidateSize(), 120); drawMode(); drawPins(); drawSide();
}
function setBase(k) {
  const d = D(); if (!BASES[k]) k = 'sat'; const b = BASES[k]; d.base = k; save(); if (baseL) map.removeLayer(baseL); if (labL) { map.removeLayer(labL); labL = null; }
  baseL = L.tileLayer(b.url, { maxZoom: b.max, attribution: b.att, ...(b.sub ? { subdomains: b.sub } : {}) }).addTo(map); baseL.on('tileerror', () => { if (navigator.onLine === false && $('#eOff')) $('#eOff').hidden = false; });
  if (k === 'sat' && d.labels && !st.q) labL = L.tileLayer(LABELS, { maxZoom: 18, opacity: 0.9 }).addTo(map);
}
const MODES = [['explore', '🔍 Explore'], ['locate', '🎯 Find it'], ['identify', '❓ What is this?'], ['mine', '📍 My places']];
function drawMode() { const el = $('#eMode'); el.innerHTML = MODES.map(([k, l]) => `<button data-m="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join(''); $$('[data-m]', el).forEach(b => b.onclick = () => { st.mode = b.dataset.m; st.q = null; st.add = false; clearQuiz(); setBase(D().base); drawMode(); drawPins(); drawSide(); }); }
const colorOf = g => { let h = 0; for (const c of String(g || 'x')) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 85% 60%)`; };
const icon = (g, on) => L.divIcon({ className: 'earth-pin', html: `<i style="background:${colorOf(g)}" class="${on ? 'on' : ''}"></i>`, iconSize: [22, 22], iconAnchor: [11, 11] });
function drawPins() {
  pinL.clearLayers(); if (st.q && !st.q.over) return; // names are never shown during a quiz
  for (const p of D().places) { const m = L.marker([p.lat, p.lng], { icon: icon(p.group, st.sel === p.id), title: p.name }).addTo(pinL); m.bindTooltip(p.name, { direction: 'top', offset: [0, -10] }); m.on('click', e => { L.DomEvent.stopPropagation(e); st.sel = p.id; drawPins(); drawSide(); }); }
}
function clearQuiz() { quizL.clearLayers(); }
/* ---------------- add / edit a place ---------------- */
function placeDlg(p, lat, lng, name) {
  const d = D(), groups = [...new Set(d.places.map(x => x.group).filter(Boolean))];
  const { el, close } = C.modal(`<div class="eyebrow">${p ? 'EDIT' : 'NEW'} PLACE</div><h2>${p ? 'Edit place' : 'Save this place'}</h2><input class="u-in" id="plN" placeholder="Name — e.g. Nathu La, Strait of Hormuz" value="${esc(p?.name || name || '')}"/><input class="u-in" id="plG" list="plL" placeholder="Group (optional) — e.g. Passes, Ports, Battles" value="${esc(p?.group || '')}" style="margin-top:8px"/><datalist id="plL">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist><textarea class="u-in" id="plT" rows="5" placeholder="Notes — why it matters, facts to remember, links…" style="margin-top:8px">${esc(p?.note || '')}</textarea><div class="u-sub">📍 ${(p?.lat ?? lat).toFixed(4)}, ${(p?.lng ?? lng).toFixed(4)}</div><div class="u-row" style="margin-top:12px"><button class="u-acc" id="plOk">Save</button>${p ? '<button class="textbtn" style="color:#ff9eac" id="plDel">Delete</button>' : ''}<button class="textbtn" id="plNo">Cancel</button></div>`);
  $('#plNo', el).onclick = close; $('#plDel', el)?.addEventListener('click', () => { d.places = d.places.filter(x => x.id !== p.id); save(); close(); st.sel = null; drawPins(); drawSide(); });
  $('#plOk', el).onclick = () => { const nm = $('#plN', el).value.trim(); if (!nm) return toast('Give the place a name'); const o = { name: nm, group: $('#plG', el).value.trim(), note: $('#plT', el).value.trim() }; if (p) Object.assign(p, o); else { const n = { id: uid(), lat: +lat.toFixed(5), lng: +lng.toFixed(5), z: Math.round(map.getZoom()), at: Date.now(), ...o }; d.places.push(n); st.sel = n.id; } save(); close(); st.add = false; $('#eMap').style.cursor = ''; drawPins(); drawSide(); toast('Place saved ✓'); };
}
/* ---------------- map click ---------------- */
function onClick(e) {
  if (st.add) return placeDlg(null, e.latlng.lat, e.latlng.lng);
  const q = st.q; if (q && !q.over && !q.done && q.sub === 'locate') return answerLocate(e.latlng);
  if (!q) { st.sel = null; drawPins(); drawSide(); }
}
/* ---------------- quizzes ---------------- */
function pool() { return SETS()[D().set]?.list || []; }
function startQuiz(kind) {
  const d = D(), list = pool(); if (list.length < (kind === 'identify' ? 4 : 1)) { toast(d.set === 'mine' ? (kind === 'identify' ? 'Save at least 4 places first (or choose a built-in set)' : 'Save some places first (or choose a built-in set)') : 'No places in this set'); return; }
  let ids = sh(list); if (d.n) ids = ids.slice(0, d.n);
  clearQuiz(); if (labL) { map.removeLayer(labL); labL = null; } if (BASES[d.base]?.labels) setBase('sat');
  st.q = { kind, list: ids, i: 0, score: 0, wrong: [], done: false, t0: Date.now(), tot: 0 }; showQ();
}
function showQ() {
  const q = st.q, p = q.list[q.i]; clearQuiz(); q.done = false; q.msg = ''; q.opt = null; q.picked = null; q.sub = q.kind;
  if (q.kind === 'identify') { const all = pool(), near = sh(all.filter(x => x.id !== p.id).sort((a, b) => map.distance([a.lat, a.lng], [p.lat, p.lng]) - map.distance([b.lat, b.lng], [p.lat, p.lng])).slice(0, 10)).slice(0, 3); q.opt = sh([p, ...near]).map(x => x.name); L.marker([p.lat, p.lng], { icon: icon('mark', true) }).addTo(quizL); fly([p.lat, p.lng], D().set === 'india' ? 6 : 5, { duration: 0.8 }); }
  else fly(D().set === 'india' ? [22.5, 79] : [20, 10], D().set === 'india' ? 4.3 : 2.2, { duration: 0.8 });
  drawPins(); drawSide();
}
const key = p => `${D().set}:${p.id}`;
function record(p, ok) { const s = D().stats, x = (s[key(p)] ||= { c: 0, w: 0 }); ok ? x.c++ : x.w++; }
function finishQ(ok, msg) { const q = st.q, p = q.list[q.i]; q.done = true; q.msg = msg; record(p, ok); if (ok) q.score++; else q.wrong.push(p); save(); drawSide(); }
function answerLocate(ll) {
  const q = st.q, p = q.list[q.i], km = map.distance(ll, [p.lat, p.lng]) / 1000, tol = D().tol, ok = km <= tol; q.tot += km;
  L.circleMarker(ll, { radius: 7, color: '#fff', fillColor: ok ? '#22c55e' : '#ef4444', fillOpacity: 1 }).addTo(quizL); L.marker([p.lat, p.lng], { icon: icon('mark', true) }).addTo(quizL).bindTooltip(p.name, { permanent: true, direction: 'top', offset: [0, -10] }).openTooltip(); L.polyline([ll, [p.lat, p.lng]], { color: ok ? '#22c55e' : '#ef4444', dashArray: '6 6' }).addTo(quizL);
  if (!ok) map.fitBounds(L.latLngBounds([ll, [p.lat, p.lng]]).pad(0.5), { maxZoom: 7 });
  finishQ(ok, ok ? `Correct! ${Math.round(km)} km off.` : `${Math.round(km)} km away. ${p.name} is marked.`);
}
function pick(i) { const q = st.q; if (!q || q.done || !q.opt) return; const p = q.list[q.i]; q.picked = i; const ok = q.opt[i] === p.name; L.tooltip({ permanent: true, direction: 'top', offset: [0, -12] }).setLatLng([p.lat, p.lng]).setContent(p.name).addTo(quizL); finishQ(ok, ok ? 'Correct!' : `It is ${p.name}.`); }
function nextQ() { const q = st.q; q.i++; if (q.i >= q.list.length) { q.over = true; clearQuiz(); drawPins(); const h = D().hist; h.unshift({ at: Date.now(), set: D().set, kind: q.kind, score: q.score, n: q.list.length, avgKm: q.kind === 'locate' ? Math.round(q.tot / q.list.length) : null }); h.length = Math.min(h.length, 40); save(); drawSide(); return; } showQ(); }
/* ---------------- search (Nominatim) ---------------- */
async function geocode(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=7&addressdetails=0&q=${encodeURIComponent(q)}`;
  try { const r = await fetch(url, { headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  catch (e) { if (window.quizinoxNet?.http) { const r = await window.quizinoxNet.http({ url, headers: { Accept: 'application/json' } }); if (r.text) return JSON.parse(r.text); } throw e; }
}
/* ---------------- side panel ---------------- */
function drawSide() {
  const el = $('#eSide'), d = D(), q = st.q;
  const layers = `<div class="nw-chips">${Object.entries(BASES).map(([k, b]) => `<button data-b="${k}" class="${d.base === k ? 'on' : ''}">${b.name}</button>`).join('')}</div>${d.base === 'sat' ? `<label class="ocr-chk"><input type="checkbox" id="eLab" ${d.labels ? 'checked' : ''}/> Show names on satellite view</label>` : ''}`;
  if (q && !q.over) { const p = q.list[q.i]; el.innerHTML = `<div class="u-glass mp-q"><div class="u-row" style="justify-content:space-between"><span class="u-sub">Question ${q.i + 1} / ${q.list.length}</span><span class="u-sub">✓ ${q.score}</span></div><div class="mp-prompt" data-listen>${q.kind === 'locate' ? `Locate: <b>${esc(d.set === 'mine' ? p.name : p.hint || p.name)}</b>` : 'Which place is marked?'}</div>${q.kind === 'locate' ? `<div class="u-sub">Tap the map where it is. Correct if within ${d.tol} km.</div>` : ''}${q.opt ? `<div class="mp-opts">${q.opt.map((o, i) => `<button class="mp-opt ${q.done ? (o === p.name ? 'ok' : i === q.picked ? 'bad' : '') : ''}" data-o="${i}" ${q.done ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>` : ''}${q.done ? `<div class="mp-fb ${/^Correct/.test(q.msg) ? 'ok' : 'bad'}">${esc(q.msg)}</div>${p.note ? `<div class="u-sub">${esc(p.note)}</div>` : p.hint && d.set !== 'mine' ? `<div class="u-sub">${esc(p.hint)}</div>` : ''}<button class="u-acc" id="eNext">${q.i + 1 >= q.list.length ? 'See result' : 'Next →'}</button>` : ''}<button class="textbtn" id="eQuit">Quit quiz</button></div>`;
    $$('[data-o]', el).forEach(b => b.onclick = () => pick(+b.dataset.o)); $('#eNext', el)?.addEventListener('click', nextQ); $('#eQuit', el).onclick = () => { st.q = null; clearQuiz(); setBase(d.base); drawPins(); drawSide(); }; return; }
  if (q?.over) { const pct = Math.round(q.score / q.list.length * 100); el.innerHTML = `<div class="u-glass mp-q"><h3>${pct >= 80 ? '🏆' : pct >= 50 ? '👍' : '💪'} ${q.score} / ${q.list.length} (${pct}%)</h3>${q.kind === 'locate' ? `<div class="u-sub">Average distance ${Math.round(q.tot / q.list.length)} km</div>` : ''}${q.wrong.length ? `<h5>Review these</h5><div class="mp-wr">${q.wrong.map((p, i) => `<button class="mini" data-see="${i}">${esc(p.name)}</button>`).join('')}</div>` : '<div class="u-sub">Perfect round!</div>'}<div class="u-row" style="margin-top:10px">${q.wrong.length ? '<button class="u-acc" id="eRetry">↻ Retry the missed ones</button>' : ''}<button class="secondary" id="eAgain">New quiz</button><button class="textbtn" id="eDone">Close</button></div></div>`;
    $$('[data-see]', el).forEach(b => b.onclick = () => { const p = q.wrong[+b.dataset.see]; clearQuiz(); L.marker([p.lat, p.lng], { icon: icon('mark', true) }).addTo(quizL).bindTooltip(p.name, { permanent: true, direction: 'top', offset: [0, -10] }).openTooltip(); fly([p.lat, p.lng], 6); }); $('#eRetry', el)?.addEventListener('click', () => { st.q = { kind: q.kind, list: sh(q.wrong), i: 0, score: 0, wrong: [], done: false, t0: Date.now(), tot: 0 }; showQ(); }); $('#eAgain', el).onclick = () => startQuiz(q.kind); $('#eDone', el).onclick = () => { st.q = null; st.mode = 'explore'; clearQuiz(); setBase(d.base); drawMode(); drawPins(); drawSide(); }; return; }
  const setSel = `<label class="u-sub">Practise on<select class="u-in" id="eSet">${Object.entries(SETS()).map(([k, v]) => `<option value="${k}" ${d.set === k ? 'selected' : ''}>${v.name} (${v.list.length})</option>`).join('')}</select></label><div class="u-form"><label>Questions<select class="u-in" id="eN">${[5, 10, 20, 0].map(n => `<option value="${n}" ${d.n === n ? 'selected' : ''}>${n || 'All'}</option>`).join('')}</select></label><label>“Find it” accuracy<select class="u-in" id="eTol">${[[400, 'Easy — within 400 km'], [150, 'Medium — within 150 km'], [60, 'Hard — within 60 km']].map(([v, l]) => `<option value="${v}" ${d.tol === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>`;
  let body = '';
  if (st.mode === 'locate' || st.mode === 'identify') body = `<div class="u-glass">${setSel}<button class="u-acc" id="eGo" style="margin-top:8px">▶ Start ${st.mode === 'locate' ? '“Find it”' : '“What is this?”'} quiz</button><div class="u-sub" style="margin-top:6px">${st.mode === 'locate' ? 'You get a name — tap the right spot. Names on the map are hidden during the quiz.' : 'A place is marked on the satellite view — choose its name from 4 options.'}</div></div>${histHtml()}`;
  else if (st.mode === 'mine') { const ps = d.places, groups = [...new Set(ps.map(p => p.group).filter(Boolean))]; body = `<div class="u-glass"><div class="u-row"><button class="u-acc" id="eAdd">${st.add ? '✕ Cancel adding' : '＋ Add a place'}</button><button class="secondary" id="eHere">📍 Save map centre</button></div><div class="u-sub" style="margin-top:6px">${st.add ? '<b>Tap the map where the place is…</b>' : 'Tap “Add a place” and then the map — or search below. Add notes to every place.'}</div>${groups.length ? `<div class="nw-chips" style="margin-top:6px"><button class="${!st.grp ? 'on' : ''}" data-g="">All</button>${groups.map(g => `<button class="${st.grp === g ? 'on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}</div>${ps.length ? `<div class="u-glass mp-list">${ps.filter(p => !st.grp || p.group === st.grp).map(p => `<div class="mp-pl ${st.sel === p.id ? 'on' : ''}" data-pl="${p.id}"><span class="mp-sw" style="background:${colorOf(p.group)}"></span><div><b>${esc(p.name)}</b><div class="u-sub">${esc(p.group || 'No group')}${p.note ? ' · ' + esc(p.note.slice(0, 60)) : ''}</div></div><button class="mini" data-pe="${p.id}">✎</button></div>`).join('')}<div class="u-row" style="margin-top:8px"><button class="mini" id="eExp">⬇ Export</button><button class="mini" id="eImp">⬆ Import</button></div></div>` : `<div class="u-glass"><div class="u-sub">No places yet. <button class="mini" id="eImp">⬆ Import places</button></div></div>`}`; }
  else { const p = d.places.find(x => x.id === st.sel); body = `<div class="u-glass"><div class="u-row"><input class="u-in" id="eQ" style="flex:1;min-width:140px" placeholder="Search any place…" value="${esc(st.sq || '')}"/><button class="u-acc" id="eS">🔎</button></div><div id="eRes">${st.res.map((r, i) => `<div class="rf-row"><div><b>${esc(String(r.display_name).split(',')[0])}</b><div class="u-sub">${esc(String(r.display_name).split(',').slice(1, 4).join(','))}</div></div><div class="u-row"><button class="mini" data-go="${i}">Go</button><button class="mini" data-sv="${i}">＋ Save</button></div></div>`).join('')}</div></div>` + (p ? `<div class="u-glass"><h3>📍 ${esc(p.name)}</h3><div class="u-sub">${esc(p.group || 'My place')} · ${p.lat.toFixed(3)}, ${p.lng.toFixed(3)}</div>${p.note ? `<div data-listen style="white-space:pre-wrap">${esc(p.note)}</div>` : ''}<div class="u-row" style="margin-top:8px"><a class="mini" href="${gEarth(p)}" target="_blank" rel="noopener">🌍 Google Earth ↗</a><a class="mini" href="${gMaps(p)}" target="_blank" rel="noopener">🗺 Google Maps ↗</a><button class="mini" id="eEd">✎ Edit</button></div></div>` : '<div class="u-glass"><div class="u-sub">Search a place, or tap one of your pins. Use the buttons below to open the current view in Google Earth.</div><div class="u-row" style="margin-top:8px"><button class="mini" id="eGE">🌍 Open this view in Google Earth ↗</button></div></div>'); }
  el.innerHTML = body + `<div class="u-glass">${layers}</div>`;
  $$('[data-b]', el).forEach(b => b.onclick = () => { setBase(b.dataset.b); drawSide(); }); $('#eLab', el)?.addEventListener('change', e => { d.labels = e.target.checked; save(); setBase(d.base); });
  $('#eSet', el)?.addEventListener('change', e => { d.set = e.target.value; save(); drawSide(); }); $('#eN', el)?.addEventListener('change', e => { d.n = +e.target.value; save(); }); $('#eTol', el)?.addEventListener('change', e => { d.tol = +e.target.value; save(); });
  $('#eGo', el)?.addEventListener('click', () => startQuiz(st.mode));
  $('#eAdd', el)?.addEventListener('click', () => { st.add = !st.add; $('#eMap').style.cursor = st.add ? 'crosshair' : ''; drawSide(); }); $('#eHere', el)?.addEventListener('click', () => { const c = map.getCenter(); placeDlg(null, c.lat, c.lng); });
  $$('[data-g]', el).forEach(b => b.onclick = () => { st.grp = b.dataset.g; drawSide(); }); $$('[data-pl]', el).forEach(r => r.onclick = ev => { if (ev.target.closest('[data-pe]')) return; const p = d.places.find(x => x.id === r.dataset.pl); st.sel = p.id; fly([p.lat, p.lng], Math.max(map.getZoom(), p.z || 8)); drawPins(); drawSide(); }); $$('[data-pe]', el).forEach(b => b.onclick = () => { const p = d.places.find(x => x.id === b.dataset.pe); placeDlg(p, p.lat, p.lng); });
  $('#eExp', el)?.addEventListener('click', () => download('my-earth-places.json', JSON.stringify(d.places, null, 1), 'application/json'));
  $('#eImp', el)?.addEventListener('click', () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { const a = JSON.parse(await i.files[0].text()); let n = 0; for (const p of a) if (p && p.name && isFinite(p.lat) && isFinite(p.lng) && !d.places.some(z => z.name === p.name && Math.abs(z.lat - p.lat) < 0.01)) { d.places.push({ id: uid(), name: String(p.name), group: p.group || '', note: p.note || '', lat: +p.lat, lng: +p.lng, z: p.z || 8, at: Date.now() }); n++; } save(); toast(`${n} places imported ✓`); drawPins(); drawSide(); } catch { toast('That file is not a places file'); } }; i.click(); });
  const go = async () => { const v = $('#eQ', el)?.value.trim(); if (!v) return; st.sq = v; $('#eRes', el).innerHTML = '<div class="u-sub">Searching…</div>'; try { st.res = await geocode(v); drawSide(); if (!st.res.length) $('#eRes').innerHTML = '<div class="u-sub">Nothing found.</div>'; } catch { $('#eRes', el).innerHTML = '<div class="u-sub red-text">Search needs internet — try again.</div>'; } };
  $('#eS', el)?.addEventListener('click', go); $('#eQ', el)?.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  $$('[data-go]', el).forEach(b => b.onclick = () => { const r = st.res[+b.dataset.go]; fly([+r.lat, +r.lon], r.boundingbox ? Math.min(12, Math.max(4, Math.round(8 - Math.log2(Math.max(0.01, Math.abs(r.boundingbox[1] - r.boundingbox[0]) + Math.abs(r.boundingbox[3] - r.boundingbox[2]))))) ) : 9); });
  $$('[data-sv]', el).forEach(b => b.onclick = () => { const r = st.res[+b.dataset.sv]; placeDlg(null, +r.lat, +r.lon, String(r.display_name).split(',')[0]); });
  $('#eEd', el)?.addEventListener('click', () => { const p = d.places.find(x => x.id === st.sel); placeDlg(p, p.lat, p.lng); });
  $('#eGE', el)?.addEventListener('click', () => { const c = map.getCenter(); window.open(gEarth({ lat: c.lat.toFixed(4), lng: c.lng.toFixed(4), alt: Math.round(40000000 / Math.pow(2, map.getZoom())) }), '_blank'); });
}
function histHtml() { const h = D().hist.slice(0, 4); return h.length ? `<div class="u-glass"><h5>Recent quizzes</h5>${h.map(x => `<div class="u-sub">${new Date(x.at).toLocaleDateString()} · ${x.kind === 'locate' ? 'Find it' : 'What is this?'} · ${esc(SETS()[x.set]?.name || x.set)} — <b>${x.score}/${x.n}</b>${x.avgKm != null ? ` · ${x.avgKm} km avg` : ''}</div>`).join('')}</div>` : ''; }
