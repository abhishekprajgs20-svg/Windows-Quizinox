// CURRENT AFFAIRS (PIB daily): automatic download of PIB press releases, reading, and OPTIONAL AI test creation.
// Shares the saved articles with the UPSC "Current Affairs Hub" (db.upsc.ca) — one article store, no duplicates.
import { C, setC, esc, $, $$, S, save, uid, head, chip, ui, empty, mdx, hasAI, ask, toast, when, dayKey, needAI, aiBanner, DAY } from './core.js';
import { sub } from '../upsc/core.js';
import { A, SRC, ST, parseFeed, hash, guessCat, GS, CATS } from '../upsc/ca.js';
import { fetchText } from '../upsc/net.js';
export const PIB_FEED = 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3';
const PIB_LIST = 'https://pib.gov.in/allRel.aspx';
const cfg = () => { const a = A(); a.pib ||= { auto: true, lastFetch: 0, feed: '', fullAuto: false, seen: 0 }; return a.pib; };
const isPib = x => /PIB/i.test(x.source || '') || /pib\.gov\.in/i.test(x.url || '');
const ensureSource = () => { const src = SRC(); let p = src.find(s => s.id === 'pib'); if (!p) { p = { id: 'pib', name: 'PIB — Press releases (RSS)', url: PIB_FEED, on: true }; src.push(p); } if (!cfg().pibOn) { p.on = true; cfg().pibOn = true; } return p; };
const strip = h => { const d = document.createElement('div'); d.innerHTML = String(h || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
/** Downloads new PIB press releases (RSS first; if the feed fails, falls back to PIB's "all releases" page). Returns {added, source, error?}. */
export async function fetchPib() {
  const a = A(), c = cfg(), p = ensureSource(); const url = c.feed || p.url || PIB_FEED; let items = [], used = 'rss', err = '';
  try { items = parseFeed(await fetchText(url), { ...p, name: 'PIB — Press releases' }); } catch (e) { err = e.message; }
  if (!items.length) { try { const html = await fetchText(PIB_LIST); const doc = new DOMParser().parseFromString(html, 'text/html'); const seen = new Set(); [...doc.querySelectorAll('a[href*="PRID="]')].forEach(l => { const href = new URL(l.getAttribute('href'), PIB_LIST).href; const t = strip(l.textContent); if (t.length < 12 || seen.has(href)) return; seen.add(href); const cat = guessCat(t); items.push({ id: hash(href), headline: t, source: 'PIB — Press releases', url: href, date: new Date().toISOString(), cat, summary: '', gs: GS[cat], keywords: [], fetched: Date.now(), analysed: false, dateApprox: true }); }); used = 'page'; } catch (e) { err = err || e.message; } }
  items.forEach(i => { i.source = 'PIB — Press releases'; });
  const have = new Set(a.articles.map(x => x.id)); let added = 0; for (const it of items) if (!have.has(it.id)) { a.articles.push(it); added++; }
  if (items.length) { c.lastFetch = Date.now(); a.updated = Date.now(); }
  if (a.articles.length > 1500) { a.articles.sort((x, y) => (y.date || '').localeCompare(x.date || '')); a.articles = a.articles.filter((x, i) => i < 1500 || a.state[x.id]?.bm || a.state[x.id]?.note); }
  save(); return { added, used, error: items.length ? '' : err || 'No articles found' };
}
/** Called by the background scheduler (needs a context for the shared helpers). */
export async function autoFetch(ctx) { setC(ctx); const r = await fetchPib(); setBadge(); return r; }
export function unseenCount() { const a = C?.db?.upsc?.ca; if (!a) return 0; const seen = a.pib?.seen || 0; return a.articles.filter(x => isPib(x) && (x.fetched || 0) > seen && !a.state?.[x.id]?.read).length; }
export function setBadge() { const b = document.getElementById('caBadge'); if (!b) return; const n = unseenCount(); b.hidden = !n; b.textContent = n > 99 ? '99+' : n; }
/** Reads the full text of a PIB release page. */
export async function loadFull(a) {
  const html = await fetchText(a.url); const doc = new DOMParser().parseFromString(html, 'text/html'); doc.querySelectorAll('script,style,nav,header,footer,aside,form,noscript').forEach(n => n.remove());
  const root = doc.querySelector('.innner-page-main-about-us-content-right-part, #PressReleaseBody, .contentdiv, article, #content') || doc.body;
  let paras = [...root.querySelectorAll('p, li, h2, h3, h4')].map(n => (n.textContent || '').replace(/\s+/g, ' ').trim()).filter(t => t.length > 25); let text = [...new Set(paras)].join('\n\n');
  if (text.length < 300) text = (root.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 200) throw new Error('Could not read the article text from this page (the site layout may have changed). Open the original link.');
  const m = (doc.body.textContent || '').match(/Ministry of [A-Z][A-Za-z&,\- ]{3,60}/); if (m && !a.ministry) a.ministry = m[0].replace(/\s+$/, '').slice(0, 70);
  a.full = text.slice(0, 40000); a.fullAt = Date.now(); save(); return a.full;
}
/* ---------------- UI ---------------- */
let F = { q: '', date: '', min: '', flag: '' }, selMode = false, sel = new Set(), fetching = false;
const dkey = x => (x.date ? dayKey(x.date) : 'Unknown');
const dlabel = k => { if (k === dayKey(Date.now())) return 'Today'; if (k === dayKey(Date.now() - DAY)) return 'Yesterday'; return k === 'Unknown' ? 'Date unknown' : new Date(k + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
export function page(ctx) {
  setC(ctx); const a = A(), c = cfg(); ensureSource(); const all = a.articles.filter(isPib); const mins = [...new Set(all.map(x => x.ministry).filter(Boolean))].sort(); const q = F.q.toLowerCase();
  const list = all.filter(x => (!q || (x.headline + ' ' + (x.summary || '') + ' ' + (x.full || '')).toLowerCase().includes(q)) && (!F.date || dkey(x) === F.date) && (!F.min || x.ministry === F.min) && (F.flag !== 'unread' || !ST(x.id).read) && (F.flag !== 'bm' || ST(x.id).bm) && (F.flag !== 'read' || ST(x.id).read)).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const groups = {}; list.slice(0, 300).forEach(x => (groups[dkey(x)] ||= []).push(x)); const days = Object.keys(groups).sort().reverse();
  c.seen = Date.now(); setBadge(); save();
  ui(head('CURRENT AFFAIRS', 'Current Affairs — PIB daily', `Press releases from the Press Information Bureau, downloaded automatically when you open the app${c.auto === false ? ' <b>(auto-download is OFF)</b>' : ''} and kept offline. ${all.length} articles saved · ${c.lastFetch ? 'last checked ' + when(c.lastFetch) : 'not downloaded yet'}. Read them here; create AI questions only when <i>you</i> want a test.`, `<button class="u-acc" id="pFetch">${fetching ? 'Fetching…' : '⟳ Fetch latest'}</button><button class="secondary" id="pSel">${selMode ? '✕ Cancel selection' : '☑ Select for test'}</button><button class="secondary" id="pCfg">⚙ Settings</button>`) +
   `<div class="u-glass"><div class="u-form"><label>Search<input class="u-in" id="pQ" value="${esc(F.q)}" placeholder="Search headlines & text…"/></label><label>Day<input type="date" class="u-in" id="pD" value="${F.date}"/></label><label>Ministry<select class="u-in" id="pM"><option value="">All</option>${mins.map(m => `<option ${F.min === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label><label>Show<select class="u-in" id="pF"><option value="">All</option><option value="unread" ${F.flag === 'unread' ? 'selected' : ''}>Unread</option><option value="read" ${F.flag === 'read' ? 'selected' : ''}>Read</option><option value="bm" ${F.flag === 'bm' ? 'selected' : ''}>★ Bookmarked</option></select></label></div></div>` +
   (days.map(k => `<div class="u-glass"><div class="u-row sp"><h3>${dlabel(k)} <small class="u-sub">· ${groups[k].length} articles</small></h3><button class="secondary" data-daytest="${k}">▶ Create ${k === dayKey(Date.now()) ? "today's" : 'this day\'s'} test</button></div>${groups[k].map(x => { const s = ST(x.id); return `<div class="pib-row ${s.read ? '' : 'unread'}" data-a="${x.id}">${selMode ? `<input type="checkbox" data-sel="${x.id}" ${sel.has(x.id) ? 'checked' : ''}/>` : ''}<div class="pib-main"><b>${esc(x.headline)}</b><small class="u-sub">${x.ministry ? esc(x.ministry) + ' · ' : ''}${esc(x.cat)}${x.full ? ' · full text saved' : ''}${x.dateApprox ? ' · date approx.' : ''}</small></div>${s.bm ? '<span>★</span>' : ''}</div>`; }).join('')}</div>`).join('') || `<div class="u-glass">${empty('📰', all.length ? 'No article matches' : 'Nothing downloaded yet', all.length ? 'Change the filters.' : 'Tap “Fetch latest”. In the Android/Windows apps this works directly; a plain browser may block PIB (CORS).')}</div>`) +
   (selMode ? `<div class="pib-bar"><b>${sel.size}</b> selected <select class="u-in" id="pN" style="width:auto"><option>5</option><option selected>10</option><option>15</option><option>20</option></select> questions <button class="u-acc" id="pMake">✦ Create test from selected</button></div>` : ''));
  wire(list, groups);
}
function wire(list, groups) {
  $('#pFetch').onclick = doFetch; $('#pSel').onclick = () => { selMode = !selMode; sel.clear(); page(C); }; $('#pCfg').onclick = settings;
  const q = $('#pQ'); q.oninput = () => { F.q = q.value.trim(); const p = q.selectionStart; page(C); const e = $('#pQ'); e.focus(); e.setSelectionRange(p, p); };
  $('#pD').onchange = e => { F.date = e.target.value; page(C); }; $('#pM').onchange = e => { F.min = e.target.value; page(C); }; $('#pF').onchange = e => { F.flag = e.target.value; page(C); };
  $$('.pib-row').forEach(r => r.onclick = e => { if (e.target.matches('input')) { const id = e.target.dataset.sel; e.target.checked ? sel.add(id) : sel.delete(id); page(C); return; } open(A().articles.find(x => x.id === r.dataset.a)); });
  $$('[data-daytest]').forEach(b => b.onclick = () => { const items = groups[b.dataset.daytest] || []; if (!items.length) return; makeTest(items, 15); });
  $('#pMake')?.addEventListener('click', () => { const items = A().articles.filter(x => sel.has(x.id)); if (!items.length) return toast('Select at least one article'); makeTest(items, Number($('#pN').value)); });
}
async function doFetch() {
  if (fetching) return; fetching = true; page(C); const r = await fetchPib(); fetching = false; page(C);
  toast(r.added ? `${r.added} new PIB article${r.added > 1 ? 's' : ''} saved ✓${r.used === 'page' ? ' (from the releases page — dates approximate)' : ''}` : r.error ? '✕ ' + r.error + ' — saved articles are still available offline.' : 'Already up to date');
}
async function open(x) {
  if (!x) return; const s = ST(x.id); s.read = true; save(); setBadge();
  const { el, close } = C.modal(`<div class="eyebrow">PIB · ${esc(x.cat)}${x.ministry ? ' · ' + esc(x.ministry) : ''}</div><h2 style="font-size:19px">${esc(x.headline)}</h2><small class="u-sub">${x.date ? new Date(x.date).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) : ''} · <a href="${esc(x.url)}" target="_blank" rel="noopener" style="color:#bda9ff">original on pib.gov.in ↗</a></small><div id="pbBody" class="pib-text">${x.full ? mdx(x.full) : `<p>${esc(x.summary || '(no summary in the feed)')}</p>`}</div><div id="pbMsg" class="u-sub"></div>
   <div class="u-row" style="margin-top:10px">${x.full ? '' : '<button class="u-acc" id="pbFull">📄 Load full article</button>'}<button class="secondary" id="pbQ5">✦ 5 questions</button><button class="secondary" id="pbQ10">✦ 10 questions</button><button class="secondary" id="pbSum">✦ Summary (AI)</button><button class="secondary" id="pbBm">${s.bm ? '★ Bookmarked' : '☆ Bookmark'}</button><button class="secondary" id="pbNote">🗒 Save to Notes</button></div><div id="pbAi"></div><textarea class="u-in" id="pbMyNote" placeholder="Your notes on this article…" style="margin-top:10px">${esc(s.note || '')}</textarea>`, { wide: true });
  $('#pbMyNote', el).onchange = e => { s.note = e.target.value; save(); };
  const full = async () => { const m = $('#pbMsg', el); m.textContent = 'Loading the full article…'; try { await loadFull(x); $('#pbBody', el).innerHTML = mdx(x.full); $('#pbFull', el)?.remove(); m.textContent = ''; return true; } catch (e) { m.innerHTML = `<span class="red-text">✕ ${esc(e.message)}</span>`; return false; } };
  $('#pbFull', el)?.addEventListener('click', full);
  const q = n => async () => { if (!x.full && x.url) await full(); close(); makeTest([x], n); }; $('#pbQ5', el).onclick = q(5); $('#pbQ10', el).onclick = q(10);
  $('#pbSum', el).onclick = async () => { if (!needAI()) return; if (!x.full && x.url) await full(); const out = $('#pbAi', el); out.innerHTML = '<div class="u-sub">AI is summarising…</div>'; try { const r = await ask(`Summarise this PIB press release for a UPSC aspirant using ONLY the text: 1) what happened, 2) key facts/figures, 3) why it matters (Prelims/Mains), 4) related syllabus topics. Be concise.\n\n${x.headline}\n${(x.full || x.summary || '').slice(0, 9000)}`, { maxTokens: 1200 }); out.innerHTML = `<div class="u-glass" style="margin-top:8px">${mdx(r.text)}</div>`; } catch (e) { out.innerHTML = `<span class="red-text">✕ ${esc(e.message)}</span>`; } };
  $('#pbBm', el).onclick = e => { s.bm = !s.bm; e.target.textContent = s.bm ? '★ Bookmarked' : '☆ Bookmark'; save(); };
  $('#pbNote', el).onclick = () => { S('notes', { items: [] }).items.push({ id: uid(), parent: null, title: x.headline.slice(0, 90), body: (x.full || x.summary || '') + `\n\nSource: PIB — ${x.url}`, tags: ['PIB', 'current-affairs'], pin: false, created: Date.now(), updated: Date.now(), order: Date.now(), chat: [], src: 'PIB' }); save(); toast('Saved to Notes ✓'); };
}
/** OPTIONAL: nothing here runs unless the user presses a "questions"/"test" button. Uses the existing AI Question Generator and quiz engine. */
async function makeTest(items, count) {
  if (!needAI()) return; const per = Math.max(900, Math.floor(15000 / items.length)); toast(items.length > 1 ? 'Preparing the articles…' : 'Preparing the article…');
  if (items.length === 1 && !items[0].full && items[0].url) { try { await loadFull(items[0]); } catch { /* the summary will be used */ } }
  const text = items.slice(0, 20).map(x => `### ${x.headline}\n${(x.full || x.summary || '').slice(0, per)}`).join('\n\n');
  if (text.replace(/###.*\n/g, '').trim().length < 150) return toast('These articles have too little text — open one and press “Load full article” first.');
  C.aiGenerator({ source: 'paste', sourceText: text, subject: 'Current Affairs', types: ['mcq', 'statement'], count });
}
function settings() {
  const c = cfg(); const { el, close } = C.modal(`<div class="eyebrow">CURRENT AFFAIRS</div><h2>Settings</h2><label class="check"><input type="checkbox" id="sAuto" ${c.auto === false ? '' : 'checked'}/> <b>Download new PIB articles automatically</b></label><div class="u-sub">When the app is open (on start and about every 3 hours) it asks pib.gov.in for new press releases — one small request. The app cannot download while it is closed; the next time you open it, it picks up everything new.</div><label class="check" style="margin-top:8px"><input type="checkbox" id="sFull" ${c.fullAuto ? 'checked' : ''}/> Also download the full text of new articles (slower, more data)</label><label class="u-sub" style="display:block;margin-top:10px">PIB feed address (change only if PIB moves it)</label><input class="u-in" id="sUrl" value="${esc(c.feed || SRC().find(s => s.id === 'pib')?.url || PIB_FEED)}"/><div class="dialog-actions"><button class="secondary" id="sReset">Reset address</button><button class="secondary" id="sClear" style="color:#ff9eac">Delete saved PIB articles</button><button class="primary" id="sSave">Save</button></div>`, { wide: true });
  $('#sSave', el).onclick = () => { c.auto = $('#sAuto', el).checked; c.fullAuto = $('#sFull', el).checked; const u = $('#sUrl', el).value.trim(); c.feed = /^https?:\/\//i.test(u) && u !== PIB_FEED ? u : ''; save(); close(); toast('Saved ✓'); page(C); };
  $('#sReset', el).onclick = () => { $('#sUrl', el).value = PIB_FEED; }; $('#sClear', el).onclick = async () => { if (await C.confirmBox('Delete saved PIB articles?', 'Bookmarked/noted ones are kept.', 'Delete', true)) { const a = A(); a.articles = a.articles.filter(x => !isPib(x) || a.state[x.id]?.bm || a.state[x.id]?.note); save(); close(); page(C); } };
}
