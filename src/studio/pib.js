// CURRENT AFFAIRS (v3.4): every RSS provider in one place — PIB, The Hindu, Indian Express, Telegram-bridge feeds, anything you add.
// Provider tabs, card list with thumbnails, a full in-app reader (image + whole article), automatic download of NEW items,
// and OPTIONAL AI tests. Shares the saved articles with the UPSC Current Affairs Hub (db.upsc.ca).
import { C, setC, esc, $, $$, S, save, uid, head, empty, mdx, hasAI, ask, toast, dayKey, needAI, DAY, ui } from './core.js';
import { A, SRC, ST, parseFeed, hash, guessCat, GS, devaFrac, DEFAULT_SOURCES } from '../upsc/ca.js';
import { fetchText } from '../upsc/net.js';
import { hue, short, ago, srcOf as srcOf3, isVisible, metaHtml, imgAttr, bodyHtml, plain, loadArticle as loadArticle3, prefetchFull, errHtml, wireErr } from '../upsc/article.js';
export const PIB_FEED = 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3';
const PIB_FEEDS = [PIB_FEED, 'https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3'];
const PIB_LIST = 'https://pib.gov.in/allRel.aspx?reg=3&lang=1';
const cfg = () => { const a = A(); a.pib ||= { auto: true, lastFetch: 0, seen: 0 }; return a.pib; };
const strip = h => { const d = document.createElement('div'); d.innerHTML = String(h || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
const srcOf = x => srcOf3(x, SRC());
/* ---------------- fetching ---------------- */
async function fetchPibItems(src) {
  const custom = src.url && !/RssMain/i.test(src.url) ? [src.url] : [src.url || PIB_FEED, ...PIB_FEEDS]; let items = [], err = '';
  for (const u of custom) { try { items = parseFeed(await fetchText(u), src); if (items.length) break; } catch (e) { err = e.message; } }
  if (!items.length) { try { const html = await fetchText(PIB_LIST); const doc = new DOMParser().parseFromString(html, 'text/html'); const seen = new Set(); [...doc.querySelectorAll('a[href*="PRID="]')].forEach(l => { const href = new URL(l.getAttribute('href'), PIB_LIST).href; const t = strip(l.textContent); if (t.length < 12 || seen.has(href)) return; seen.add(href); const cat = guessCat(t); items.push({ id: hash(href + '|' + src.id), headline: t, source: src.name, sourceId: src.id, url: href, date: new Date().toISOString(), dateApprox: true, cat, summary: '', gs: GS[cat], keywords: [], fetched: Date.now(), analysed: false, image: '', full: '' }); }); } catch (e) { err = err || e.message; } }
  if (!items.length) throw new Error(err || 'No articles found');
  return items;
}
async function fetchSource(src) {
  const isPib = src.id === 'pib' || /pib\.gov\.in/i.test(src.url); let items = isPib ? await fetchPibItems(src) : parseFeed(await fetchText(src.url), src);
  if (src.englishOnly !== false) items = items.filter(i => devaFrac(i.headline + ' ' + i.summary) < 0.25);
  return items;
}
/** Downloads new items from every enabled provider (in parallel). Returns {added, per:[{name, added, error}]}. onEach() fires as soon as ONE provider finishes/fails, so errors show up immediately. */
export async function fetchAll(ctx, onEach) {
  if (ctx) setC(ctx);
  const a = A(), c = cfg(), srcs = SRC().filter(s => s.on); const have = new Set(a.articles.map(x => x.id)), haveU = new Set(a.articles.map(x => x.url).filter(Boolean)); let added = 0; const per = []; const fresh = [];
  await Promise.all(srcs.map(async s => {
    let n = 0;
    try { const items = await fetchSource(s); for (const it of items) if (!have.has(it.id) && !(it.url && haveU.has(it.url))) { a.articles.push(it); fresh.push(it); have.add(it.id); if (it.url) haveU.add(it.url); n++; } s.last = { at: Date.now(), added: n, total: items.length, error: '', hidden: false }; }
    catch (e) { s.last = { at: Date.now(), added: 0, total: 0, error: e?.message || 'failed', hidden: false }; }
    added += n; per.push({ name: s.name, added: n, error: s.last.error }); save(); try { onEach?.(s); } catch { /* */ }
  }));
  if (per.some(p => !p.error)) { c.lastFetch = Date.now(); a.updated = Date.now(); }
  if (a.articles.length > 1800) { a.articles.sort((x, y) => (y.date || '').localeCompare(x.date || '')); a.articles = a.articles.filter((x, i) => i < 1800 || a.state[x.id]?.bm || a.state[x.id]?.note); }
  save();
  // quietly download the full text + images (and exact time) of the newest items in the background
  prefetchFull(fresh.sort((x, y) => (y.date || '').localeCompare(x.date || '')), save).catch(() => {});
  return { added, per };
}
export async function autoFetch(ctx) { setC(ctx); const r = await fetchAll(); setBadge(); return r; }
export function unseenCount() { const a = C?.db?.upsc?.ca; if (!a) return 0; const seen = a.pib?.seen || 0; return a.articles.filter(x => (x.fetched || 0) > seen && !a.state?.[x.id]?.read).length; }
export function setBadge() { const b = document.getElementById('caBadge'); if (!b) return; const n = unseenCount(); b.hidden = !n; b.textContent = n > 99 ? '99+' : n; }
/* ---------------- full article extraction (shared module: text, images, exact date) ---------------- */
export const loadArticle = a => loadArticle3(a, save);
/* ---------------- UI ---------------- */
const triedFull = new Set(); let F = { q: '', date: '', flag: '', src: '' }, selMode = false, sel = new Set(), fetching = false, reading = null, fz = 16;
const dkey = x => (x.date ? dayKey(x.date) : 'Unknown');
const dlabel = k => { if (k === dayKey(Date.now())) return 'Today'; if (k === dayKey(Date.now() - DAY)) return 'Yesterday'; return k === 'Unknown' ? 'Date unknown' : new Date(k + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }); };
export function page(ctx) {
  setC(ctx); const a = A(), c = cfg(); const srcs = SRC(); if (!c.pibMig) { const pb = srcs.find(x => x.id === 'pib'); if (pb) pb.on = true; c.pibMig = true; save(); }
  if (reading && a.articles.find(x => x.id === reading)) return reader(a.articles.find(x => x.id === reading)); reading = null;
  const all = a.articles.filter(x => isVisible(x, srcs)); const q = F.q.toLowerCase();
  const matches = x => (!q || (x.headline + ' ' + (x.summary || '') + ' ' + (x.full || '')).toLowerCase().includes(q)) && (!F.date || dkey(x) === F.date) && (F.flag !== 'unread' || !ST(x.id).read) && (F.flag !== 'bm' || ST(x.id).bm) && (F.flag !== 'read' || ST(x.id).read);
  const base = all.filter(matches); const list = base.filter(x => !F.src || (srcOf(x).id === F.src)).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const groups = {}; list.slice(0, 250).forEach(x => (groups[dkey(x)] ||= []).push(x)); const days = Object.keys(groups).sort().reverse(); const allDays = [...new Set(all.map(dkey))].sort().reverse().slice(0, 40);
  const cnt = id => base.filter(x => srcOf(x).id === id && !ST(x.id).read).length;
  ui(head('CURRENT AFFAIRS', 'Current Affairs', `${all.length} articles saved · ${c.lastFetch ? 'updated ' + ago(new Date(c.lastFetch).toISOString()) : 'not downloaded yet'}. New articles are downloaded automatically when the app is open${c.auto === false ? ' (auto-download is OFF)' : ''}.`, `<button class="u-acc" id="nFetch">${fetching ? 'Fetching…' : '⟳ Refresh'}</button><button class="secondary" id="nSel">${selMode ? '✕ Cancel' : '☑ Select for test'}</button><button class="secondary" id="nSrc">⚙ Sources</button>`) +
   `<div class="nw-chips"><button class="${!F.src ? 'on' : ''}" data-src="">All <i>${base.filter(x => !ST(x.id).read).length}</i></button>${srcs.filter(s => s.on || all.some(x => srcOf(x).id === s.id)).map(s => `<button class="${F.src === s.id ? 'on' : ''}" data-src="${esc(s.id)}" style="--h:${hue(s.id)}"><b class="nw-dot"></b>${esc(short(s.name))} <i>${cnt(s.id)}</i></button>`).join('')}</div>
   <div class="nw-filters"><input class="u-in" id="nQ" value="${esc(F.q)}" placeholder="Search…"/><select class="u-in" id="nD"><option value="">Any day</option>${allDays.map(d => `<option value="${d}" ${F.date === d ? 'selected' : ''}>${dlabel(d)}</option>`).join('')}</select><select class="u-in" id="nF"><option value="">All</option><option value="unread" ${F.flag === 'unread' ? 'selected' : ''}>Unread</option><option value="read" ${F.flag === 'read' ? 'selected' : ''}>Read</option><option value="bm" ${F.flag === 'bm' ? 'selected' : ''}>★ Saved</option></select></div>
   ${errHtml(srcs)}` +
   (days.map(k => `<div class="nw-day"><div class="nw-dayh"><h3>${dlabel(k)} <small>· ${groups[k].length}</small></h3><button class="secondary" data-daytest="${k}">▶ Test</button></div>${groups[k].map(card).join('')}</div>`).join('') || `<div class="u-glass">${empty('📰', all.length ? 'No article matches' : 'Nothing downloaded yet', all.length ? 'Change the filters.' : 'Tap Refresh. Add or manage providers under ⚙ Sources.')}</div>`) +
   (selMode ? `<div class="pib-bar"><b>${sel.size}</b> selected <select class="u-in" id="nN" style="width:auto"><option>5</option><option selected>10</option><option>15</option><option>20</option></select> Qs <button class="u-acc" id="nMake">✦ Create test</button></div>` : ''));
  wire(groups); c.seen = Date.now(); setBadge();
}
function card(x) {
  const s = ST(x.id), sr = srcOf(x);
  return `<article class="nw-card ${s.read ? '' : 'unread'}" data-a="${x.id}" style="--h:${hue(sr.id)}">${selMode ? `<input type="checkbox" data-sel="${x.id}" ${sel.has(x.id) ? 'checked' : ''}/>` : ''}<div class="nw-text"><div class="nw-meta">${metaHtml(x, SRC())}${s.read ? '' : '<i class="nw-new"></i>'}${s.bm ? '<span>★</span>' : ''}</div><h4>${esc(x.headline)}</h4>${x.summary ? `<p>${esc(x.summary)}</p>` : ''}<div class="nw-tags"><span>${esc(x.cat)}</span>${x.full ? '<span>full text</span>' : ''}</div></div>${x.image ? `<img class="nw-thumb" src="${esc(x.image)}" alt="" loading="lazy" ${imgAttr}/>` : ''}</article>`;
}
function wire(groups) {
  wireErr(document, SRC(), () => page(C), save);
  $('#nFetch').onclick = doFetch; $('#nSel').onclick = () => { selMode = !selMode; sel.clear(); page(C); }; $('#nSrc').onclick = () => sources(C);
  $$('[data-src]').forEach(b => b.onclick = () => { F.src = b.dataset.src; page(C); });
  const q = $('#nQ'); q.oninput = () => { F.q = q.value.trim(); const p = q.selectionStart; page(C); const e = $('#nQ'); e.focus(); e.setSelectionRange(p, p); };
  $('#nD').onchange = e => { F.date = e.target.value; page(C); }; $('#nF').onchange = e => { F.flag = e.target.value; page(C); };
  $$('.nw-card').forEach(r => r.onclick = e => { if (e.target.matches('input')) { const id = e.target.dataset.sel; e.target.checked ? sel.add(id) : sel.delete(id); page(C); return; } if (selMode) return; reading = r.dataset.a; page(C); window.scrollTo(0, 0); });
  $$('[data-daytest]').forEach(b => b.onclick = () => { const items = groups[b.dataset.daytest] || []; if (items.length) makeTest(items, 15); });
  $('#nMake')?.addEventListener('click', () => { const items = A().articles.filter(x => sel.has(x.id)); if (!items.length) return toast('Select at least one article'); makeTest(items, Number($('#nN').value)); });
}
async function doFetch() {
  if (fetching) return; fetching = true; page(C); let r; try { r = await fetchAll(C, () => { if (!reading) page(C); }); } catch (e) { r = { added: 0, per: [{ error: e.message }] }; } fetching = false; page(C);
  const bad = r.per.filter(p => p.error); toast(r.added ? `${r.added} new article${r.added > 1 ? 's' : ''} ✓${bad.length ? ` · ${bad.length} source(s) failed (see ⚠)` : ''}` : bad.length === r.per.length && bad.length ? '✕ ' + bad[0].error : 'Already up to date');
}
/* ---------------- reader ---------------- */
async function reader(x) {
  const s = ST(x.id); s.read = true; save(); setBadge(); const sr = srcOf(x); const list = A().articles.filter(y => isVisible(y, SRC())).filter(y => !F.src || srcOf(y).id === F.src).sort((p, q) => (q.date || '').localeCompare(p.date || '')); const i = list.findIndex(y => y.id === x.id);
  const body = () => bodyHtml(x);
  ui(`<div class="nw-reader" style="--h:${hue(sr.id)};--fz:${fz}px"><div class="nw-rbar"><button class="secondary" id="rBack">‹ Back</button><div class="u-row"><button class="secondary" id="rAm">A−</button><button class="secondary" id="rAp">A+</button><button class="secondary" id="rPrev" ${i <= 0 ? 'disabled' : ''}>‹</button><button class="secondary" id="rNext" ${i < 0 || i >= list.length - 1 ? 'disabled' : ''}>›</button></div></div>
   ${x.image ? `<img class="nw-hero" src="${esc(x.image)}" alt="" ${imgAttr}/>` : ''}
   <div class="nw-meta" style="margin-top:10px">${metaHtml(x, SRC())}${x.ministry ? `<span>${esc(x.ministry)}</span>` : ''}</div>
   <h1 class="nw-title">${esc(x.headline)}</h1><div class="nw-tags"><span>${esc(x.cat)}</span><span>${esc(x.gs || '')}</span></div>
   <div id="rBody" class="nw-body">${body()}</div><div id="rMsg" class="u-sub">${!x.full && x.url ? '<span class="dots"><span></span><span></span><span></span></span> Loading the full article…' : ''}</div>
   <div class="nw-actions"><button class="secondary" id="rBm">${s.bm ? '★ Saved' : '☆ Save'}</button><button class="secondary" id="rSum">✦ Summary</button><button class="secondary" id="rQ5">✦ 5 Qs</button><button class="secondary" id="rQ10">✦ 10 Qs</button><button class="secondary" id="rNote">🗒 To Notes</button>${x.url ? `<a class="secondary btn-like" href="${esc(x.url)}" target="_blank" rel="noopener">Open original ↗</a>` : ''}</div><div id="rAi"></div><textarea class="u-in" id="rMy" placeholder="Your notes on this article…">${esc(s.note || '')}</textarea></div>`);
  window.scrollTo(0, 0);
  $('#rBack').onclick = () => { reading = null; page(C); }; $('#rAm').onclick = () => { fz = Math.max(13, fz - 1); reader(x); }; $('#rAp').onclick = () => { fz = Math.min(24, fz + 1); reader(x); };
  $('#rPrev').onclick = () => { reading = list[i - 1].id; page(C); }; $('#rNext').onclick = () => { reading = list[i + 1].id; page(C); };
  $('#rMy').onchange = e => { s.note = e.target.value; save(); }; $('#rBm').onclick = e => { s.bm = !s.bm; e.target.textContent = s.bm ? '★ Saved' : '☆ Save'; save(); };
  const load = async (force) => { if ((x.full && !force) || !x.url) return; triedFull.add(x.id); const m = $('#rMsg'); if (m) m.innerHTML = '<span class="dots"><span></span><span></span><span></span></span> Loading the full article…'; try { await loadArticle(x); if (reading === x.id && $('#rBody')) { reader(x); } } catch (e) { const mm = $('#rMsg'); if (mm) mm.innerHTML = `<span class="red-text">✕ ${esc(e.message)}</span> <button class="secondary" id="rRetry">Retry</button>`; $('#rRetry')?.addEventListener('click', () => load(true)); } };
  if (x.url && !triedFull.has(x.id) && (!x.full || x.full.length < 1200)) { triedFull.add(x.id); load(!!x.full); } // once per article per session (never loops)
  $('#rSum').onclick = async () => { if (!needAI()) return; const out = $('#rAi'); out.innerHTML = '<div class="u-sub">Quizinox AI is summarising…</div>'; try { const r = await ask(`Summarise this news item for a UPSC aspirant using ONLY the text: 1) what happened, 2) key facts/figures, 3) why it matters (Prelims/Mains), 4) related syllabus topics. Be concise.\n\n${x.headline}\n${plain(x.full || x.summary || '').slice(0, 9000)}`, { maxTokens: 1200 }); out.innerHTML = `<div class="u-glass" style="margin-top:8px">${mdx(r.text)}</div>`; } catch (e) { out.innerHTML = `<span class="red-text">✕ ${esc(e.message)}</span>`; } };
  const q = n => async () => { if (!x.full && x.url) { try { await loadArticle(x); } catch { /* summary will be used */ } } makeTest([x], n); }; $('#rQ5').onclick = q(5); $('#rQ10').onclick = q(10);
  $('#rNote').onclick = () => { S('notes', { items: [] }).items.push({ id: uid(), parent: null, title: x.headline.slice(0, 90), body: plain(x.full || x.summary || '') + `\n\nSource: ${short(sr.name)} — ${x.url}`, tags: ['current-affairs'], pin: false, created: Date.now(), updated: Date.now(), order: Date.now(), chat: [], src: short(sr.name) }); save(); toast('Saved to Notes ✓'); };
}
/** OPTIONAL: runs only when the user presses a "Qs"/"Test" button. Uses the existing AI Question Generator and quiz engine. */
async function makeTest(items, count) {
  if (!needAI()) return; const per = Math.max(900, Math.floor(15000 / items.length)); toast(items.length > 1 ? 'Preparing the articles…' : 'Preparing the article…');
  if (items.length === 1 && !items[0].full && items[0].url) { try { await loadArticle(items[0]); } catch { /* summary will be used */ } }
  const text = items.slice(0, 20).map(x => `### ${x.headline}\n${plain(x.full || x.summary || '').slice(0, per)}`).join('\n\n');
  if (text.replace(/###.*\n/g, '').trim().length < 150) return toast('These articles have too little text — open one so its full article loads first.');
  C.aiGenerator({ source: 'paste', sourceText: text, subject: 'Current Affairs', types: ['mcq', 'statement'], count });
}
/* ---------------- sources ---------------- */
export function sources(ctx, onDone) {
  if (ctx) setC(ctx); const open = () => { const c = cfg(); const { el, close } = C.modal(`<div class="eyebrow">CURRENT AFFAIRS</div><h2>Providers (RSS sources)</h2><p class="u-sub">Each provider appears as its own tab. Add any public RSS/Atom feed — for a Telegram channel use an RSS bridge address for that channel (newest items are always read first).</p>${SRC().map((s, i) => `<div class="nw-srcrow" style="--h:${hue(s.id)}"><div class="u-row"><input type="checkbox" data-on="${i}" ${s.on ? 'checked' : ''}/><b class="nw-dot"></b><b style="flex:1;min-width:0;overflow-wrap:anywhere">${esc(s.name)}</b><button class="textbtn" data-test="${i}">Test</button><button class="textbtn" data-del="${i}" style="color:#ff9eac">✕</button></div><small class="u-sub" style="overflow-wrap:anywhere">${esc(s.url)}</small><label class="check"><input type="checkbox" data-en="${i}" ${s.englishOnly !== false ? 'checked' : ''}/> English articles only</label>${s.last ? `<small class="${s.last.error ? 'red-text' : 'u-sub'}">${s.last.error ? '⚠ ' + esc(s.last.error) : `✓ ${new Date(s.last.at).toLocaleString()} · ${s.last.total} read, ${s.last.added} new`}</small>` : ''}</div>`).join('')}
   <div class="u-form" style="margin-top:10px"><label>Name<input class="u-in" id="sn" placeholder="e.g. Telegram — Daily CA"/></label><label>RSS address<input class="u-in" id="su" placeholder="https://…"/></label></div>
   <label class="check" style="margin-top:8px"><input type="checkbox" id="sAuto" ${c.auto === false ? '' : 'checked'}/> <b>Download new articles automatically</b> (when the app is open: on start, about every 3 hours, when you return to the app)</label>
   <div class="dialog-actions" style="flex-wrap:wrap"><button class="secondary" id="sRes">Restore defaults</button><button class="secondary" id="sAdd">＋ Add provider</button><button class="primary" id="sDone">Done</button></div><div id="sOut" class="u-sub"></div>`, { wide: true });
    $$('[data-on]', el).forEach(b => b.onchange = () => { SRC()[+b.dataset.on].on = b.checked; save(); }); $$('[data-en]', el).forEach(b => b.onchange = () => { SRC()[+b.dataset.en].englishOnly = b.checked; save(); });
    $$('[data-del]', el).forEach(b => b.onclick = () => { SRC().splice(+b.dataset.del, 1); save(); close(); open(); });
    $$('[data-test]', el).forEach(b => b.onclick = async () => { const s = SRC()[+b.dataset.test]; $('#sOut', el).textContent = `Testing ${short(s.name)}…`; try { const it = await fetchSource(s); $('#sOut', el).innerHTML = `✓ ${esc(short(s.name))}: ${it.length} items, newest: <b>${esc(it[0]?.headline || '—')}</b> (${ago(it[0]?.date)})`; } catch (e) { $('#sOut', el).innerHTML = `<span class="red-text">✕ ${esc(e.message)}</span>`; } });
    $('#sAdd', el).onclick = () => { const n = $('#sn', el).value.trim(), u = $('#su', el).value.trim(); if (!n || !/^https?:\/\//i.test(u)) return toast('Enter a name and an http(s) address'); SRC().push({ id: hash(u), name: n, url: u, on: true }); save(); close(); open(); };
    $('#sRes', el).onclick = () => { const keep = SRC().filter(s => !DEFAULT_SOURCES.some(d => d.id === s.id)); A().sources = [...DEFAULT_SOURCES.map(s => ({ ...s, on: true })), ...keep]; save(); close(); open(); };
    $('#sAuto', el).onchange = e => { c.auto = e.target.checked; save(); }; $('#sDone', el).onclick = () => { close(); (onDone || (() => page(C)))(); };
  }; open();
}

/** Opens one article in the reader (used by Ctrl+K search). */
export function openArticle(id, ctx) { reading = id; if (ctx?.setTab) ctx.setTab('currentaffairs'); }
