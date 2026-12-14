// Quick Reference library (v3.7): ~240 built-in facts across all GS subjects (Articles, Schedules, Amendments, cases, committees, conventions, indices, timelines, …),
// plus your own entries, entries picked from the quizzes you already have, and entries brought in from the web (Wikipedia, any article link, saved Current Affairs articles).
import { C, setC, esc, $, $$, S, save, uid, head, ui, empty, toast, when } from './core.js';
import { REFS, SUBJECTS } from './refdata.js';
const R = () => S('refs', { mine: [], fav: [], hidden: [] });
const ALL_SUBJ = [...SUBJECTS, 'Current Affairs', 'Other'];
const TYPES = ['Article', 'Schedule', 'Amendment', 'Case', 'Body', 'Committee', 'Act', 'Convention', 'Treaty', 'Organisation', 'Timeline', 'Person', 'Fact', 'Concept', 'Index', 'Mission', 'Note'];
const BUILT = REFS.map(r => ({ ...r, id: 'b:' + r.t, built: true }));
let F = { s: '', ty: '', q: '', fav: false, mine: false }, open = null, shown = 40, QI = null, view = 'lib';
const all = () => { const r = R(); const hid = new Set(r.hidden); return [...r.mine.map(e => ({ id: e.id, s: e.subject, ty: e.ty || 'Note', t: e.title, d: e.body, k: e.k || '', mine: true, url: e.url, at: e.at })), ...BUILT.filter(b => !hid.has(b.id))]; };
const isFav = id => R().fav.includes(id);
/* ---- matching library entries against quiz questions ---- */
const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 }, ORDN = Object.keys(ORD);
const ordSuffix = n => (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
function matcher(e) {
  const t = e.t, parts = [];
  let m = t.match(/^Articles?\s+([\d\w–\-, and]+?)(?:\s+[—(]|$)/i);
  if (m) { for (const x of m[1].matchAll(/(\d+)([A-Z]?)\s*[–-]\s*(\d+)([A-Z]?)|(\d+[A-Z]?)/g)) { if (x[1] && x[3]) for (let n = +x[1]; n <= +x[3] && n - +x[1] < 40; n++) parts.push(String(n)); else if (x[5]) parts.push(x[5]); } if (parts.length) return new RegExp(`\\bart(?:icles?|\\.)?\\s*(?:${[...new Set(parts)].join('|')})(?![0-9A-Za-z])`, 'i'); }
  const am = [...t.matchAll(/(\d+)(?:st|nd|rd|th)/g)].map(x => x[1]); if (/Amendment/i.test(t) && am.length) return new RegExp(`\\b(?:${am.join('|')})(?:st|nd|rd|th)\\s+(?:constitution(?:al)?\\s+)?amendment`, 'i');
  const sc = t.match(/^(\w+)\s+Schedule/i); if (sc && ORD[sc[1].toLowerCase()]) { const n = ORD[sc[1].toLowerCase()]; return new RegExp(`\\b(?:${sc[1]}|${n}${ordSuffix(n)})\\s+schedule`, 'i'); }
  const main = t.split(/\s[—(]/)[0].replace(/[^A-Za-z0-9 .&']/g, ' ').trim(); if (main.length >= 7) return new RegExp(main.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'i'); return null;
}
function qIndex() { if (QI) return QI; QI = []; for (const q of C.db.quizzes || []) for (const x of q.questions || []) QI.push({ quiz: q.title, text: x.text || '', ex: x.explanation || '', opts: (x.options || []).join(' | ') }); return QI; }
const mentions = e => { const re = matcher(e); if (!re) return []; const out = []; for (const q of qIndex()) if (re.test(q.text) || re.test(q.ex) || re.test(q.opts)) out.push(q); return out; };
/* ---- page ---- */
export function page(ctx) {
  setC(ctx); QI = null; const inb = window.__refInbox; if (inb) { window.__refInbox = null; return editDlg(null, { title: inb.title, body: inb.body, subject: 'Other' }, true); }
  if (window.__refOpen) { open = window.__refOpen; window.__refOpen = null; F = { s: '', ty: '', q: '', fav: false, mine: false }; }
  const list = filtered(), counts = {}; all().forEach(e => { counts[e.s] = (counts[e.s] || 0) + 1; }); const nMine = R().mine.length;
  ui(head('QUICK REFERENCE', 'Reference library', `${all().length} entries (${nMine} yours) across all subjects — works offline. Built-in facts are a revision aid: confirm anything critical in the official source (the Constitution, India Code, ministry sites).`, '<button class="u-acc" id="rfAdd">＋ Add entry</button><button class="secondary" id="rfQz">▶ From my quizzes</button><button class="secondary" id="rfWeb">🌐 From the web</button>') +
   `<div class="nw-chips"><button class="${!F.s ? 'on' : ''}" data-s="">All <i>${all().length}</i></button>${ALL_SUBJ.filter(s => counts[s]).map(s => `<button class="${F.s === s ? 'on' : ''}" data-s="${esc(s)}">${esc(s)} <i>${counts[s]}</i></button>`).join('')}</div>
   <div class="u-glass"><div class="u-row"><input class="u-in" id="rfQ" style="flex:1;min-width:180px" value="${esc(F.q)}" placeholder="Search — e.g. Article 21, Ramsar, Kesavananda, GST…"/><select class="u-in" id="rfT" style="width:auto"><option value="">All types</option>${TYPES.map(t => `<option ${F.ty === t ? 'selected' : ''}>${t}</option>`).join('')}</select><label class="ocr-chk"><input type="checkbox" id="rfFav" ${F.fav ? 'checked' : ''}/> ★ Favourites</label><label class="ocr-chk"><input type="checkbox" id="rfMine" ${F.mine ? 'checked' : ''}/> My entries</label></div></div><div id="rfList">${listHtml(list)}</div>`);
  wire();
}
const hit = (txt, w) => (/^\d+$/.test(w) ? new RegExp(`(^|\\D)${w}(?!\\d)`).test(txt) : txt.includes(w));
function filtered() {
  const q = F.q.toLowerCase().split(/\s+/).filter(Boolean), fav = new Set(R().fav);
  return all().filter(e => (!F.s || e.s === F.s) && (!F.ty || e.ty === F.ty) && (!F.fav || fav.has(e.id)) && (!F.mine || e.mine) && q.every(w => hit((e.t + ' ' + e.d + ' ' + e.k + ' ' + e.s + ' ' + e.ty).toLowerCase(), w)));
}
function listHtml(list) {
  if (!list.length) return `<div class="u-glass">${empty('📚', 'Nothing matches', 'Try fewer words, or add your own entry.')}</div>`;
  return list.slice(0, shown).map(card).join('') + (list.length > shown ? `<div style="text-align:center;margin:10px"><button class="secondary" id="rfMore">Show more (${list.length - shown})</button></div>` : '');
}
function card(e) {
  const o = open === e.id, fav = isFav(e.id);
  return `<div class="rf ${o ? 'open' : ''}" data-id="${esc(e.id)}"><div class="rf-h"><div class="nw-tags"><span>${esc(e.s)}</span><span>${esc(e.ty)}</span>${e.mine ? '<span>Mine</span>' : ''}</div><button class="rf-star ${fav ? 'on' : ''}" data-fav="${esc(e.id)}" title="Favourite">${fav ? '★' : '☆'}</button></div><h4>${esc(e.t)}</h4>` +
   (o ? `<div class="rf-d" data-listen>${esc(e.d).replace(/\n/g, '<br>')}</div>${e.url ? `<div class="u-sub">Source: <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.url.slice(0, 70))}</a></div>` : ''}<div class="rf-q" data-q="${esc(e.id)}"></div><div class="u-row" style="margin-top:8px"><button class="mini" data-fc="${esc(e.id)}">🃏 Flashcard</button><button class="mini" data-nt="${esc(e.id)}">🗒 To note</button><button class="mini" data-ed="${esc(e.id)}">✎ ${e.mine ? 'Edit' : 'Customise'}</button><button class="mini" data-dl="${esc(e.id)}">🗑 ${e.mine ? 'Delete' : 'Hide'}</button></div>` : `<p>${esc(e.d.slice(0, 150))}${e.d.length > 150 ? '…' : ''}</p>`) + '</div>';
}
function wire() {
  $$('[data-s]').forEach(b => b.onclick = () => { F.s = b.dataset.s; shown = 40; page(C); });
  const q = $('#rfQ'); let t; q.oninput = () => { F.q = q.value.trim(); shown = 40; clearTimeout(t); t = setTimeout(refresh, 90); };
  $('#rfT').onchange = e => { F.ty = e.target.value; shown = 40; refresh(); }; $('#rfFav').onchange = e => { F.fav = e.target.checked; refresh(); }; $('#rfMine').onchange = e => { F.mine = e.target.checked; refresh(); };
  $('#rfAdd').onclick = () => editDlg(null); $('#rfQz').onclick = quizPanel; $('#rfWeb').onclick = webDlg; bindList();
}
const refresh = () => { $('#rfList').innerHTML = listHtml(filtered()); bindList(); };
function bindList() {
  const el = $('#rfList'); const byId = id => all().find(e => e.id === id);
  $$('.rf', el).forEach(c => c.onclick = ev => { if (ev.target.closest('button,a')) return; const id = c.dataset.id; open = open === id ? null : id; refresh(); if (open) { c.scrollIntoView?.({ block: 'nearest' }); showMentions(open); } });
  $$('[data-fav]', el).forEach(b => b.onclick = ev => { ev.stopPropagation(); const r = R(), id = b.dataset.fav; r.fav = r.fav.includes(id) ? r.fav.filter(x => x !== id) : [...r.fav, id]; save(); b.classList.toggle('on'); b.textContent = r.fav.includes(id) ? '★' : '☆'; });
  $$('[data-fc]', el).forEach(b => b.onclick = async () => { const e = byId(b.dataset.fc); const m = await import('../upsc/flash.js'); m.addCardsToDeck('Reference', [{ front: e.t, back: e.d }], 'Reference'); toast('Flashcard added ✓'); });
  $$('[data-nt]', el).forEach(b => b.onclick = async () => { const e = byId(b.dataset.nt); const o = await import('./ocr.js'); o.addNote(e.t, e.d); toast('Saved to Notes ✓'); });
  $$('[data-ed]', el).forEach(b => b.onclick = () => { const e = byId(b.dataset.ed); editDlg(e.mine ? e.id : null, e.mine ? null : { title: e.t, body: e.d, subject: e.s, ty: e.ty, hide: e.id }); });
  $$('[data-dl]', el).forEach(b => b.onclick = async () => { const e = byId(b.dataset.dl); if (!await C.confirmBox(e.mine ? 'Delete this entry?' : 'Hide this built-in entry?', e.mine ? 'It will be removed.' : 'You can bring it back by pressing “Restore hidden” in the entry menu.', e.mine ? 'Delete' : 'Hide', true)) return; const r = R(); if (e.mine) r.mine = r.mine.filter(x => x.id !== e.id); else r.hidden.push(e.id); open = null; save(); refresh(); });
  $('#rfMore')?.addEventListener('click', () => { shown += 40; refresh(); }); if (open) showMentions(open);
}
function showMentions(id) {
  const e = all().find(x => x.id === id), box = document.querySelector(`.rf-q[data-q="${CSS.escape(id)}"]`); if (!e || !box) return;
  setTimeout(() => { const m = mentions(e); box.innerHTML = m.length ? `<details><summary class="u-sub">📎 Appears in ${m.length} of your quiz question${m.length > 1 ? 's' : ''}</summary>${m.slice(0, 6).map(x => `<div class="rf-qq"><small>${esc(x.quiz)}</small><div>${esc(x.text.slice(0, 220))}</div>${x.ex ? `<div class="u-sub">${esc(x.ex.slice(0, 200))}</div>` : ''}</div>`).join('')}</details>` : ''; }, 20);
}
/* ---- add / edit ---- */
function editDlg(id, pre, fromInbox) {
  const r = R(), e = id ? r.mine.find(x => x.id === id) : null, v = e ? { title: e.title, body: e.body, subject: e.subject, ty: e.ty, url: e.url } : { title: '', body: '', subject: 'Other', ty: 'Note', ...(pre || {}) };
  const { el, close } = C.modal(`<div class="eyebrow">${e ? 'EDIT' : 'NEW'} ENTRY</div><h2>${e ? 'Edit entry' : 'Add to the library'}</h2><label class="u-sub">Title</label><input class="u-in" id="rTt" value="${esc(v.title)}" placeholder="e.g. Article 142 — Complete justice"/><div class="u-form" style="margin-top:8px"><label>Subject<select class="u-in" id="rSu">${ALL_SUBJ.map(s => `<option ${s === v.subject ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label><label>Type<select class="u-in" id="rTy">${TYPES.map(t => `<option ${t === v.ty ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div><label class="u-sub">Details</label><textarea class="u-in" id="rBd" rows="8" placeholder="Facts, explanation, examples…">${esc(v.body)}</textarea><div class="u-row" style="margin-top:12px"><button class="u-acc" id="rOk">Save</button><button class="textbtn" id="rNo">Cancel</button>${r.hidden.length ? '<button class="textbtn" id="rRest">Restore hidden built-ins</button>' : ''}</div>`);
  $('#rNo', el).onclick = () => { close(); if (fromInbox) page(C); }; $('#rRest', el)?.addEventListener('click', () => { r.hidden = []; save(); close(); page(C); toast('Restored ✓'); });
  $('#rOk', el).onclick = () => { const title = $('#rTt', el).value.trim(), body = $('#rBd', el).value.trim(); if (!title || !body) return toast('Add a title and some details'); const o = { title, body, subject: $('#rSu', el).value, ty: $('#rTy', el).value }; if (e) Object.assign(e, o); else { r.mine.unshift({ id: uid(), ...o, url: v.url || '', at: Date.now() }); if (pre?.hide) r.hidden.push(pre.hide); } save(); close(); toast('Saved ✓'); open = null; page(C); };
}
/* ---- from my quizzes ---- */
function scanQuizzes() {
  const found = new Map(); const add = (key, label, kind, q) => { let f = found.get(key); if (!f) found.set(key, f = { label, kind, n: 0, qs: [] }); f.n++; if (f.qs.length < 6) f.qs.push(q); };
  const scan = q => { const txt = q.text + ' ' + q.ex;
    for (const m of txt.matchAll(/\bArt(?:icle|\.)?\s*(\d{1,3}[A-Z]?)(?![0-9A-Za-z])/gi)) add('Article ' + m[1].toUpperCase(), 'Article ' + m[1].toUpperCase(), 'Article', q);
    for (const m of txt.matchAll(/\b(\d{1,3})(?:st|nd|rd|th)\s+(?:Constitution(?:al)?\s+)?Amendment/gi)) add('Amendment ' + m[1], `${m[1]}${ordSuffix(+m[1])} Amendment`, 'Amendment', q);
    for (const m of txt.matchAll(new RegExp(`\\b(${ORDN.join('|')})\\s+Schedule`, 'gi'))) { const w = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(); add('Schedule ' + w, w + ' Schedule', 'Schedule', q); }
    for (const m of txt.matchAll(/\b((?:[A-Z][A-Za-z()&',-]+\s){1,6}Act,?\s(?:19|20)\d\d)\b/g)) add('Act ' + m[1].replace(/,/g, ''), m[1].replace(/,/g, ''), 'Act', q);
    for (const m of txt.matchAll(/\b([A-Z][A-Za-z.]+(?:\s[A-Z][A-Za-z.]+){0,3}\sv\.?\s[A-Z][A-Za-z.]+(?:\s[A-Z][A-Za-z.]+){0,3})/g)) add('Case ' + m[1], m[1], 'Case', q);
    for (const m of txt.matchAll(/\b((?:[A-Z][A-Za-z]+\s){0,3}(?:Convention|Protocol|Treaty|Agreement|Accord)(?:\s(?:of|on)\s(?:19|20)\d\d)?)\b/g)) if (m[1].length > 12) add('Treaty ' + m[1], m[1], 'Convention', q);
  };
  for (const q of qIndex()) scan(q); return [...found.values()].filter(f => f.n >= 1).sort((a, b) => b.n - a.n);
}
function quizPanel() {
  view = 'qz'; const qn = qIndex().length; if (!qn) return toast('You have no quiz questions yet');
  const { el, close } = C.modal('<div class="eyebrow">FROM YOUR QUIZZES</div><h2>Articles, Acts, cases… found in your questions</h2><div class="u-sub">Scanning…</div>');
  setTimeout(() => {
    const items = scanQuizzes(), have = new Set(all().map(e => e.t.toLowerCase())); const inLib = it => { const re = matcher({ t: it.label }); return all().some(e => e.t.toLowerCase() === it.label.toLowerCase() || (re && re.test(e.t))); };
    const rows = items.slice(0, 120).map((it, i) => ({ ...it, i, lib: inLib(it) }));
    el.querySelector('.u-sub').outerHTML = `<div class="u-sub">${qn} questions scanned · ${items.length} items found · ${rows.filter(x => x.lib).length} already in the library (top 120 shown).</div><div class="u-row" style="margin:8px 0"><button class="u-acc mini" id="qAll">＋ Add all missing (up to 30)</button><button class="textbtn" id="qX">Close</button></div><div class="rf-scan">${rows.map(x => `<div class="rf-row"><div><b>${esc(x.label)}</b> <small class="u-sub">${x.kind} · ${x.n}×</small></div><div class="u-row">${x.lib ? '<span class="u-sub">✓ in library</span>' : `<button class="mini" data-ad="${x.i}">＋ Add</button>`}<button class="mini" data-sq="${x.i}">Questions</button></div><div class="rf-qs" id="qs${x.i}" hidden>${x.qs.map(q => `<div class="rf-qq"><small>${esc(q.quiz)}</small><div>${esc(q.text.slice(0, 200))}</div></div>`).join('')}</div></div>`).join('')}</div>`;
    const mk = x => { const ex = [...new Set(x.qs.map(q => q.ex).filter(Boolean))].slice(0, 3); const body = ex.length ? ex.join('\n\n') : x.qs.slice(0, 2).map(q => q.text).join('\n\n'); const r = R(); r.mine.unshift({ id: uid(), title: x.label, body: `From your quizzes (${x.n} question${x.n > 1 ? 's' : ''}):\n\n${body}`, subject: x.kind === 'Article' || x.kind === 'Amendment' || x.kind === 'Schedule' || x.kind === 'Case' ? 'Polity' : x.kind === 'Convention' ? 'Environment' : 'Other', ty: x.kind === 'Convention' ? 'Convention' : x.kind, url: '', at: Date.now() }); };
    el.querySelectorAll('[data-sq]').forEach(b => b.onclick = () => { const d = el.querySelector('#qs' + b.dataset.sq); d.hidden = !d.hidden; });
    el.querySelectorAll('[data-ad]').forEach(b => b.onclick = () => { mk(rows[+b.dataset.ad]); save(); b.replaceWith(Object.assign(document.createElement('span'), { className: 'u-sub', textContent: '✓ added' })); });
    el.querySelector('#qX').onclick = () => { close(); page(C); }; el.querySelector('#qAll').onclick = () => { const miss = rows.filter(x => !x.lib).slice(0, 30); miss.forEach(mk); save(); toast(`${miss.length} entries added ✓ — edit them any time`); close(); page(C); };
  }, 30);
}
/* ---- from the web ---- */
function webDlg() {
  const { el, close } = C.modal(`<div class="eyebrow">FROM THE WEB</div><h2>Bring in an article</h2><div class="u-tabs"><button data-wt="wiki" class="on">Wikipedia</button><button data-wt="url">Web link</button><button data-wt="ca">Saved Current Affairs</button></div><div id="wBody"></div>`); const body = $('#wBody', el);
  const show = t => { el.querySelectorAll('[data-wt]').forEach(b => b.classList.toggle('on', b.dataset.wt === t)); if (t === 'wiki') wiki(); else if (t === 'url') urlTab(); else caTab(); };
  el.querySelectorAll('[data-wt]').forEach(b => b.onclick = () => show(b.dataset.wt));
  const save1 = (title, text, url, subject) => { const r = R(); r.mine.unshift({ id: uid(), title, body: text, subject: subject || 'Other', ty: 'Note', url: url || '', at: Date.now() }); save(); toast('Added to the library ✓'); };
  const subjSel = id => `<select class="u-in" id="${id}" style="width:auto">${ALL_SUBJ.map(s => `<option>${esc(s)}</option>`).join('')}</select>`;
  function wiki() { body.innerHTML = `<div class="u-row"><input class="u-in" id="wq" style="flex:1" placeholder="Search Wikipedia — e.g. Finance Commission of India"/><button class="u-acc" id="wg">Search</button></div><div id="wr" class="u-sub" style="margin-top:8px"></div>`; const go = async () => { const q = $('#wq', el).value.trim(); if (!q) return; const r = $('#wr', el); r.textContent = 'Searching…'; try { const j = await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=8&format=json&origin=*`)).json(); const hits = j.query?.search || []; r.innerHTML = hits.length ? hits.map(h => `<div class="rf-row"><div><b>${esc(h.title)}</b><div class="u-sub">${esc(h.snippet.replace(/<[^>]+>/g, ''))}…</div></div><button class="mini" data-wp="${esc(h.title)}">Preview</button></div>`).join('') : 'No results.'; r.querySelectorAll('[data-wp]').forEach(b => b.onclick = () => prev(b.dataset.wp)); } catch { r.textContent = 'Could not reach Wikipedia. Check your internet connection.'; } }; $('#wg', el).onclick = go; $('#wq', el).onkeydown = e => { if (e.key === 'Enter') go(); }; }
  async function prev(title) { const r = $('#wr', el); r.textContent = 'Loading…'; try { const j = await (await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`)).json(); const url = j.content_urls?.desktop?.page || ''; r.innerHTML = `<h3>${esc(j.title)}</h3><textarea class="u-in" id="wTx" rows="9">${esc(j.extract || '')}</textarea><div class="u-row" style="margin-top:8px">${subjSel('wSu')}<button class="u-acc" id="wSv">＋ Add to library</button></div><div class="u-sub">Text from Wikipedia (CC BY-SA). Source link is kept with the entry.</div>`; $('#wSv', el).onclick = () => save1(j.title, $('#wTx', el).value, url, $('#wSu', el).value); } catch { r.textContent = 'Could not load this page.'; } }
  function urlTab() { body.innerHTML = `<div class="u-row"><input class="u-in" id="wu" style="flex:1" placeholder="https://… any news / explainer article"/><button class="u-acc" id="wug">Fetch</button></div><div id="wr" class="u-sub" style="margin-top:8px"></div>`; $('#wug', el).onclick = async () => { const u = $('#wu', el).value.trim(); if (!/^https?:\/\//i.test(u)) return toast('Paste a full link starting with https://'); const r = $('#wr', el); r.textContent = 'Fetching the article…'; try { const [{ fetchText }, { extract, plain }] = await Promise.all([import('../upsc/net.js'), import('../upsc/article.js')]); const html = await fetchText(u, { kind: 'page' }); const x = extract(html, u); const title = (new DOMParser().parseFromString(html, 'text/html').title || u).trim().slice(0, 140); r.innerHTML = `<input class="u-in" id="wTi" value="${esc(title)}"/><textarea class="u-in" id="wTx" rows="9" style="margin-top:6px">${esc(plain(x.text).slice(0, 8000))}</textarea><div class="u-row" style="margin-top:8px">${subjSel('wSu')}<button class="u-acc" id="wSv">＋ Add to library</button></div><div class="u-sub">Trim the text to the part you want to keep. The link is saved as the source.</div>`; $('#wSv', el).onclick = () => save1($('#wTi', el).value.trim() || title, $('#wTx', el).value, u, $('#wSu', el).value); } catch (e) { r.innerHTML = `<span class="red-text">✕ ${esc(e.message)}</span>`; } }; }
  function caTab() { const arts = (C.db.upsc?.ca?.articles || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 60); body.innerHTML = arts.length ? `<input class="u-in" id="wf" placeholder="Filter saved articles"/><div id="wr" style="max-height:48vh;overflow:auto;margin-top:8px">${arts.map((a, i) => `<div class="rf-row" data-t="${esc(a.headline.toLowerCase())}"><div><b>${esc(a.headline)}</b><div class="u-sub">${esc(a.source || '')}${a.date ? ' · ' + new Date(a.date).toLocaleDateString() : ''}</div></div><button class="mini" data-ca="${i}">＋ Add</button></div>`).join('')}</div>` : '<div class="u-sub">No saved Current Affairs articles yet — fetch some first.</div>'; $('#wf', el)?.addEventListener('input', e => { const q = e.target.value.toLowerCase(); el.querySelectorAll('[data-t]').forEach(r => { r.hidden = !r.dataset.t.includes(q); }); }); el.querySelectorAll('[data-ca]').forEach(b => b.onclick = async () => { const a = arts[+b.dataset.ca]; const { plain } = await import('../upsc/article.js'); save1(a.headline, plain(a.full || a.summary || '').slice(0, 8000) || a.summary || '', a.url, 'Current Affairs'); b.replaceWith(Object.assign(document.createElement('span'), { className: 'u-sub', textContent: '✓ added' })); }); }
  show('wiki');
}
