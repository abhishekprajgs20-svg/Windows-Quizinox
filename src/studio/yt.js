// YouTube (v3.6): "YouTube Search" (videos + search history + recently watched) and "Shorts" (Study / Fun, vertical player, auto-next).
// Uses the free official YouTube Data API v3 (your own key, kept only on this device) and YouTube's official embedded player. Nothing is downloaded or re-hosted.
import { C, setC, esc, $, $$, head, ui, empty, toast, S, save } from './core.js';
const API = 'https://www.googleapis.com/youtube/v3/';
const cfg = () => S('yt', () => ({ key: '', hist: [], watched: [], cache: {}, quota: { d: '', u: 0 } }));
const ptDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const spend = n => { const q = cfg().quota; const d = ptDay(); if (q.d !== d) { q.d = d; q.u = 0; } q.u += n; save(); };
const used = () => { const q = cfg().quota; return q.d === ptDay() ? q.u : 0; };
const dec = s => { const t = document.createElement('textarea'); t.innerHTML = String(s || ''); return t.value; };
const dur = iso => { const m = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const fmtDur = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtN = n => { n = +n || 0; return n >= 1e7 ? (n / 1e6).toFixed(0) + 'M' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(0) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n); };
const embed = (id, extra = '') => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&modestbranding=1${extra}`;
const FRAME = 'allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"';
/* ---------------- API ---------------- */
function niceErr(j, status) {
  const e = j?.error || {}; const r = e.errors?.[0]?.reason || e.status || '';
  if (/quota|dailyLimit|rateLimit/i.test(r)) return 'Today’s free YouTube quota is finished. It resets around 12:30–1:30 PM IST. Your saved results still work.';
  if (/keyInvalid|API_KEY_INVALID|badRequest/i.test(r) && /key/i.test(e.message || '')) return 'This API key is not valid. Re-copy it from Google Cloud (Credentials) and save it again.';
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(r) || /not been used|disabled/i.test(e.message || '')) return 'YouTube Data API v3 is not enabled for this key’s project. In Google Cloud: APIs & Services → Library → YouTube Data API v3 → Enable.';
  if (/forbidden|ipRefererBlocked|API_KEY_(HTTP|ANDROID|IOS)/i.test(r) || status === 403) return 'YouTube refused this key. In Google Cloud set the key’s “Application restrictions” to None (API restriction: YouTube Data API v3).';
  return e.message || `YouTube returned HTTP ${status}`;
}
async function api(path, params, cost) {
  const c = cfg(); if (!c.key) throw new Error('NOKEY'); if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline.');
  const u = new URL(API + path); Object.entries({ ...params, key: c.key }).forEach(([k, v]) => { if (v !== '' && v != null) u.searchParams.set(k, v); });
  let r; try { r = await fetch(u); } catch { throw new Error('Could not reach YouTube. Check your internet connection.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(niceErr(j, r.status)); spend(cost); return j;
}
/** One search page → slim video objects (duration, views, embeddable) — cached 6 h on this device to save the free quota. */
async function find({ q, token = '', extra = {}, maxDur = 0 }) {
  const c = cfg(), ck = JSON.stringify([q, token, extra, maxDur]); const hit = c.cache[ck]; if (hit && Date.now() - hit.at < 6 * 3600e3) return hit.v;
  const s = await api('search', { part: 'snippet', type: 'video', maxResults: 25, q, pageToken: token, safeSearch: 'moderate', ...extra }, 100);
  const rows = (s.items || []).filter(i => i.id?.videoId && i.snippet?.liveBroadcastContent !== 'live'); const det = {};
  if (rows.length) { const v = await api('videos', { part: 'contentDetails,statistics,status', id: rows.map(i => i.id.videoId).join(',') }, 1); for (const x of v.items || []) det[x.id] = x; }
  let items = rows.map(i => { const d = det[i.id.videoId]; return { id: i.id.videoId, title: dec(i.snippet.title), ch: dec(i.snippet.channelTitle), thumb: i.snippet.thumbnails?.medium?.url || i.snippet.thumbnails?.default?.url || '', pub: i.snippet.publishedAt, dur: dur(d?.contentDetails?.duration), views: d?.statistics?.viewCount || 0, ok: d?.status?.embeddable !== false }; }).filter(x => x.ok && x.dur > 0);
  if (maxDur) items = items.filter(x => x.dur <= maxDur);
  const v = { items, next: s.nextPageToken || '' }; c.cache[ck] = { at: Date.now(), v }; const ks = Object.keys(c.cache); if (ks.length > 40) ks.sort((a, b) => c.cache[a].at - c.cache[b].at).slice(0, ks.length - 40).forEach(k => delete c.cache[k]); save(); return v;
}
/* ---------------- key setup ---------------- */
function keyCard(again) {
  const c = cfg(); const has = !!c.key;
  return `<div class="u-glass" style="margin:10px 0"><h3>${has ? '🔑 YouTube API key' : '🔑 Add your free YouTube API key'}</h3>${has ? '' : '<p class="u-sub">One-time setup (free, no card): Google Cloud → create project → enable <b>YouTube Data API v3</b> → Credentials → Create API key (API restriction: YouTube Data API v3, Application restriction: None). Paste it below. It stays only on this device.</p>'}
  <div class="u-row"><input class="u-in" id="ytKey" type="password" style="flex:1;min-width:200px" placeholder="${has ? '•••••••• (saved) — paste a new key to replace' : 'AIza…'}" autocomplete="off"/><button class="u-acc" id="ytKeySave">Save &amp; test</button>${has ? '<button class="secondary" id="ytKeyDel">Remove</button>' : ''}</div><div id="ytKeyMsg" class="u-sub" style="margin-top:6px"></div></div>`;
}
function wireKey(again) {
  const s = $('#ytKeySave'); if (!s) return; const msg = t => { const m = $('#ytKeyMsg'); if (m) m.innerHTML = t; };
  s.onclick = async () => { const k = $('#ytKey').value.trim(); if (!/^AIza[\w-]{20,}$/.test(k)) return msg('<span class="red-text">✕ That does not look like a Google API key (it starts with AIza…).</span>'); const c = cfg(), old = c.key; c.key = k; msg('Testing the key…'); try { await api('videos', { part: 'id', id: 'dQw4w9WgXcQ' }, 1); save(); toast('YouTube key saved ✓'); again(); } catch (e) { c.key = old; save(); msg(`<span class="red-text">✕ ${esc(e.message)}</span>`); } };
  const d = $('#ytKeyDel'); if (d) d.onclick = () => { cfg().key = ''; save(); again(); };
}
const quotaLine = () => `<div class="u-sub" style="margin-top:10px">Free daily quota used today: ≈ ${Math.min(100, Math.round(used() / 100))} of ~100 searches (resets around 12:30–1:30 PM IST). Results are cached on this device for 6 hours.</div>`;
/* ---------------- YouTube Search page ---------------- */
let SR = { q: '', dur: '', items: [], next: '', busy: false, err: '', play: null };
export function searchPage(ctx) {
  setC(ctx); const c = cfg();
  if (!c.key) { ui(head('YOUTUBE', 'YouTube Search', 'Search any topic and watch the related videos here, inside QUIZINOX.') + keyCard()); return wireKey(() => searchPage(C)); }
  const p = SR.play;
  ui(head('YOUTUBE', 'YouTube Search', 'Search any topic and watch the related videos here. Your searches and recently watched videos are saved on this device.') +
   `<div class="u-glass"><div class="u-row"><input class="u-in" id="ytQ" style="flex:1;min-width:180px" value="${esc(SR.q)}" placeholder="Search YouTube… e.g. Indian polity lecture"/><select class="u-in" id="ytD" style="width:auto"><option value="">Any length</option><option value="short" ${SR.dur === 'short' ? 'selected' : ''}>Under 4 min</option><option value="medium" ${SR.dur === 'medium' ? 'selected' : ''}>4–20 min</option><option value="long" ${SR.dur === 'long' ? 'selected' : ''}>Over 20 min</option></select><button class="u-acc" id="ytGo">${SR.busy ? 'Searching…' : '🔎 Search'}</button></div>
   ${c.hist.length ? `<div class="nw-chips" style="margin-top:10px">${c.hist.slice(0, 14).map((h, i) => `<button data-h="${i}" title="${esc(new Date(h.at).toLocaleString())}">🕘 ${esc(h.q)} <i data-hx="${i}">✕</i></button>`).join('')}<button data-hclear>Clear history</button></div>` : '<div class="u-sub" style="margin-top:8px">Your search history will appear here.</div>'}</div>` +
   (p ? `<div class="yt-player u-glass" id="ytPlayer"><div class="yt-16x9"><iframe src="${embed(p.id)}" ${FRAME} title="${esc(p.title)}"></iframe></div><h3 style="margin:10px 0 2px">${esc(p.title)}</h3><div class="u-sub">${esc(p.ch)} · ${fmtN(p.views)} views</div><div class="u-row"><a class="secondary btn-like" href="https://www.youtube.com/watch?v=${p.id}" target="_blank" rel="noopener">Open on YouTube ↗</a><button class="secondary" id="ytClose">✕ Close player</button></div></div>` : '') +
   (SR.err ? `<div class="nw-err"><span>⚠ ${esc(SR.err)}</span><button class="nw-x" id="ytErrX" aria-label="Hide">✕</button></div>` : '') +
   (SR.items.length ? `<div class="yt-list">${SR.items.map(card).join('')}</div>${SR.next ? `<div style="text-align:center;margin:12px"><button class="secondary" id="ytMore">${SR.busy ? 'Loading…' : 'Load more'}</button></div>` : ''}` : (SR.busy ? '' : `<div class="u-glass">${empty('▶', SR.q ? 'No videos found' : 'Search to begin', SR.q ? 'Try different words.' : 'Type a topic above and press Search.')}</div>`)) +
   (c.watched.length ? `<div class="u-glass" style="margin-top:12px"><h3>Recently watched</h3>${c.watched.slice(0, 8).map((w, i) => `<div class="yt-w" data-w="${i}"><b>${esc(w.title)}</b><small class="u-sub">${esc(w.ch)} · ${esc(new Date(w.at).toLocaleString())}</small></div>`).join('')}<button class="textbtn" data-wclear>Clear watched list</button></div>` : '') + quotaLine() + `<details style="margin-top:10px"><summary class="u-sub" style="cursor:pointer">Change / remove API key</summary>${keyCard()}</details>`);
  wireKey(() => searchPage(C));
  const run = (q, more) => doSearch(q, more);
  $('#ytGo').onclick = () => run($('#ytQ').value.trim()); $('#ytQ').onkeydown = e => { if (e.key === 'Enter') run($('#ytQ').value.trim()); }; $('#ytD').onchange = e => { SR.dur = e.target.value; if (SR.q) run(SR.q); };
  $$('[data-h]').forEach(b => b.onclick = e => { if (e.target.dataset.hx !== undefined) { c.hist.splice(+e.target.dataset.hx, 1); save(); return searchPage(C); } run(c.hist[+b.dataset.h].q); });
  $$('[data-hclear]').forEach(b => b.onclick = () => { c.hist = []; save(); searchPage(C); });
  $$('[data-v]').forEach(r => r.onclick = () => { const v = SR.items.find(x => x.id === r.dataset.v); if (v) playVideo(v); });
  $$('[data-w]').forEach(r => r.onclick = () => { const w = c.watched[+r.dataset.w]; if (w) playVideo(w, true); });
  $$('[data-wclear]').forEach(b => b.onclick = () => { c.watched = []; save(); searchPage(C); });
  $('#ytClose')?.addEventListener('click', () => { SR.play = null; searchPage(C); }); $('#ytErrX')?.addEventListener('click', () => { SR.err = ''; searchPage(C); }); $('#ytMore')?.addEventListener('click', () => run(SR.q, true));
}
const card = v => `<div class="yt-card" data-v="${v.id}"><div class="yt-th"><img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer"/><span class="yt-dur">${fmtDur(v.dur)}</span></div><div class="yt-tx"><h4>${esc(v.title)}</h4><div class="u-sub">${esc(v.ch)}</div><div class="u-sub">${fmtN(v.views)} views · ${v.pub ? new Date(v.pub).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</div></div></div>`;
function playVideo(v, noRec) {
  SR.play = v; if (!noRec) { const c = cfg(); c.watched = [{ id: v.id, title: v.title, ch: v.ch, views: v.views, at: Date.now() }, ...c.watched.filter(w => w.id !== v.id)].slice(0, 100); save(); }
  searchPage(C); document.getElementById('ytPlayer')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
async function doSearch(q, more) {
  if (!q || SR.busy) return; const c = cfg(); const token = more ? SR.next : '';
  if (!more) { SR.q = q; SR.items = []; SR.next = ''; c.hist = [{ q, at: Date.now() }, ...c.hist.filter(h => h.q.toLowerCase() !== q.toLowerCase())].slice(0, 100); save(); }
  SR.busy = true; SR.err = ''; searchPage(C);
  try { const r = await find({ q, token, extra: { videoDuration: SR.dur } }); const have = new Set(SR.items.map(x => x.id)); SR.items.push(...r.items.filter(x => !have.has(x.id))); SR.next = r.next; }
  catch (e) { SR.err = e.message; }
  SR.busy = false; searchPage(C);
}
/* ---------------- Shorts page ---------------- */
const TOPICS = {
  study: [{ l: 'GK & facts', q: 'general knowledge facts', cat: '27' }, { l: 'UPSC', q: 'UPSC explained', cat: '27' }, { l: 'Current affairs', q: 'current affairs india', cat: '25' }, { l: 'Science', q: 'science facts', cat: '28' }, { l: 'History', q: 'history facts', cat: '27' }, { l: 'Polity', q: 'indian polity constitution', cat: '27' }, { l: 'Geography', q: 'geography facts', cat: '27' }, { l: 'Economy', q: 'economy explained', cat: '27' }],
  fun: [{ l: 'Comedy', q: 'comedy', cat: '23' }, { l: 'Funny', q: 'funny moments', cat: '23' }, { l: 'Stand-up', q: 'stand up comedy', cat: '23' }, { l: 'Entertainment', q: 'entertainment', cat: '24' }, { l: 'Animals', q: 'funny animals', cat: '15' }, { l: 'Music', q: 'music', cat: '10' }]
};
let SH = { mode: 'study', topic: 0, lang: '', items: [], idx: 0, next: '', busy: false, err: '', key: '' };
const shKey = () => `${SH.mode}|${SH.topic}|${SH.lang}`;
export function shortsPage(ctx) {
  setC(ctx); const c = cfg();
  if (!c.key) { ui(head('YOUTUBE', 'Shorts', 'Short vertical videos — Study (knowledge) or Fun (comedy & entertainment).') + keyCard()); return wireKey(() => shortsPage(C)); }
  const tp = TOPICS[SH.mode]; const v = SH.items[SH.idx];
  ui(head('YOUTUBE', 'Shorts', 'Short vertical videos. Study shows knowledge-based shorts only; Fun shows comedy and entertainment only.') +
   `<div class="u-tabs"><button data-m="study" class="${SH.mode === 'study' ? 'on' : ''}">📚 Study</button><button data-m="fun" class="${SH.mode === 'fun' ? 'on' : ''}">😂 Fun</button></div>
   <div class="nw-chips">${tp.map((t, i) => `<button data-t="${i}" class="${SH.topic === i ? 'on' : ''}">${esc(t.l)}</button>`).join('')}<select class="u-in" id="shLang" style="width:auto;flex:none"><option value="">Any language</option><option value="en" ${SH.lang === 'en' ? 'selected' : ''}>English</option><option value="hi" ${SH.lang === 'hi' ? 'selected' : ''}>Hindi</option></select></div>` +
   (SH.err ? `<div class="nw-err"><span>⚠ ${esc(SH.err)}</span><button class="nw-x" id="shErrX" aria-label="Hide">✕</button></div>` : '') +
   (v ? `<div class="yt-sh"><div class="yt-stage"><iframe id="shFrame" src="${embed(v.id)}" ${FRAME} title="${esc(v.title)}"></iframe><div class="yt-nav"><button id="shPrev" ${SH.idx <= 0 ? 'disabled' : ''} aria-label="Previous">▲</button><span>${SH.idx + 1}/${SH.items.length}</span><button id="shNext" aria-label="Next">▼</button></div></div><div class="yt-shinfo"><b>${esc(v.title)}</b><div class="u-sub">${esc(v.ch)} · ${fmtN(v.views)} views</div><a class="secondary btn-like" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">Open on YouTube ↗</a><div class="u-sub" style="margin-top:6px">Tip: ↑ ↓ keys also work. The next short plays automatically when one ends.</div></div></div>` : `<div class="u-glass">${SH.busy ? '<div class="u-sub">Finding shorts…</div>' : empty(SH.mode === 'study' ? '📚' : '😂', 'No shorts loaded', 'Pick a topic above, or press Load shorts.', '<button class="u-acc" id="shLoad">Load shorts</button>')}</div>`) +
   quotaLine());
  wireKey(() => shortsPage(C));
  $$('[data-m]').forEach(b => b.onclick = () => { SH.mode = b.dataset.m; SH.topic = 0; resetShorts(); });
  $$('[data-t]').forEach(b => b.onclick = () => { SH.topic = +b.dataset.t; resetShorts(); }); $('#shLang').onchange = e => { SH.lang = e.target.value; resetShorts(); };
  $('#shLoad')?.addEventListener('click', () => loadShorts()); $('#shErrX')?.addEventListener('click', () => { SH.err = ''; shortsPage(C); });
  $('#shPrev')?.addEventListener('click', () => go(-1)); $('#shNext')?.addEventListener('click', () => go(1));
  const f = $('#shFrame'); if (f) f.onload = () => { try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: 1, channel: 'widget' }), '*'); } catch { /* */ } };
  if (!SH.items.length && !SH.busy && !SH.err) loadShorts();
}
function resetShorts() { SH.items = []; SH.idx = 0; SH.next = ''; SH.err = ''; shortsPage(C); }
function go(d) {
  const n = SH.idx + d; if (n < 0) return; if (n >= SH.items.length) { if (SH.next && !SH.busy) loadShorts(true); return; } SH.idx = n; const v = SH.items[n];
  const f = $('#shFrame'); if (!f) return shortsPage(C); // light update: swap the video without redrawing the page
  f.src = embed(v.id); f.title = v.title; const inf = $('.yt-shinfo'); if (inf) inf.querySelector('b').textContent = v.title; const sp = $('.yt-nav span'); if (sp) sp.textContent = `${n + 1}/${SH.items.length}`; $('#shPrev').disabled = n <= 0; const a = $('.yt-shinfo a'); if (a) a.href = 'https://www.youtube.com/watch?v=' + v.id; const sub = inf?.querySelector('.u-sub'); if (sub) sub.textContent = `${v.ch} · ${fmtN(v.views)} views`;
  if (n >= SH.items.length - 3 && SH.next && !SH.busy) loadShorts(true, true);
}
async function loadShorts(more, quiet) {
  if (SH.busy) return; const k = shKey(); const t = TOPICS[SH.mode][SH.topic]; SH.busy = true; SH.err = ''; if (!quiet) shortsPage(C);
  try {
    const have = new Set(SH.items.map(x => x.id)); let token = more ? SH.next : '', got = 0;
    for (let page = 0; page < 3 && got < 6; page++) { // up to 3 result pages (each ≈100 quota units) to collect enough real shorts
      const r = await find({ q: `${t.q} #shorts`, token, maxDur: 120, extra: { videoDuration: 'short', videoCategoryId: t.cat, regionCode: 'IN', relevanceLanguage: SH.lang } }); if (k !== shKey()) return;
      for (const x of r.items) if (!have.has(x.id)) { have.add(x.id); SH.items.push(x); got++; } token = r.next; SH.next = token; if (!token) break;
    }
    if (!more) SH.items = shuffle(SH.items);
    if (!got && !SH.items.length) SH.err = 'No shorts found for this topic right now. Try another topic.';
  } catch (e) { SH.err = e.message; }
  SH.busy = false; if (document.getElementById('shFrame') && quiet) { const sp = $('.yt-nav span'); if (sp) sp.textContent = `${SH.idx + 1}/${SH.items.length}`; return; } if (k === shKey()) shortsPage(C);
}
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/* auto-next when a short ends + keyboard arrows (registered once) */
if (typeof window !== 'undefined' && !window.__ytShorts) {
  window.__ytShorts = 1; let last = 0;
  window.addEventListener('message', e => { if (!/youtube/i.test(e.origin || '') || !document.getElementById('shFrame')) return; let d = e.data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } } const ended = (d?.event === 'onStateChange' && d.info === 0) || (d?.event === 'infoDelivery' && d.info?.playerState === 0); if (ended && Date.now() - last > 2500) { last = Date.now(); go(1); } });
  document.addEventListener('keydown', e => { if (!document.getElementById('shFrame') || /input|textarea|select/i.test(e.target.tagName)) return; if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1); } else if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1); } });
}
