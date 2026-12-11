// Current Affairs Hub: configurable RSS sources, offline article store, AI analysis grounded in retrieved text only.
import { C, setC, esc, $, $$, sub, stats, persist, head, chip, tabsHtml, ui, uid, dayKey, ask, hasAI, SYSTEM_UPSC, toast, empty, generateFor, mdx } from './core.js';
import { fetchText } from './net.js';
import { devaFrac as _dv, plain, parseLooseDate, BAD_IMG, bodyHtml, loadArticle, errHtml, wireErr, metaHtml, imgAttr, isVisible, short, hue, srcOf } from './article.js';
import { addCardsToDeck } from './flash.js';

export const CATS = ['Polity and Governance', 'International Relations', 'Economy', 'Environment', 'Science and Technology', 'Internal Security', 'Social Issues', 'Government Schemes', 'Reports and Indices', 'Art and Culture', 'Agriculture', 'Geography'];
const RULES = { 'Polity and Governance': 'parliament supreme court high court constitution bill election commission governor president cabinet tribunal lok sabha rajya sabha', 'International Relations': 'bilateral summit treaty united nations un foreign minister ambassador brics quad g20 asean china pakistan russia', 'Economy': 'gdp inflation rbi repo budget gst fiscal trade tax rupee bank sebi export import growth', 'Environment': 'climate wildlife forest pollution tiger emission biodiversity wetland ramsar carbon national park species', 'Science and Technology': 'isro satellite space mission ai quantum vaccine genome research semiconductor drdo missile', 'Internal Security': 'terror militant naxal maoist border security bsf crpf cyber ncb insurgency', 'Social Issues': 'women children health education poverty tribal caste migration nutrition literacy', 'Government Schemes': 'yojana scheme mission pradhan mantri pm- launched scheme beneficiaries', 'Reports and Indices': 'index report ranking survey released ranks global hunger hdi', 'Art and Culture': 'heritage unesco temple festival monument dance folk archaeological', 'Agriculture': 'farmer crop msp kharif rabi irrigation fertiliser agriculture monsoon sowing', 'Geography': 'earthquake cyclone flood river glacier volcano landslide island' };
export const GS = { 'Polity and Governance': 'GS II', 'International Relations': 'GS II', 'Economy': 'GS III', 'Environment': 'GS III', 'Science and Technology': 'GS III', 'Internal Security': 'GS III', 'Social Issues': 'GS I / II', 'Government Schemes': 'GS II', 'Reports and Indices': 'GS II / III', 'Art and Culture': 'GS I', 'Agriculture': 'GS III', 'Geography': 'GS I' };
// Editable by the user. These are the publishers' public RSS feeds; publishers can change or remove feeds at any time.
export const DEFAULT_SOURCES = [
  { id: 'hindu', name: 'The Hindu — National', url: 'https://www.thehindu.com/news/national/feeder/default.rss', on: true, englishOnly: true },
  { id: 'ie', name: 'The Indian Express — India', url: 'https://indianexpress.com/section/india/feed/', on: true, englishOnly: true },
  { id: 'pib', name: 'PIB — Press Releases', url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', on: true, englishOnly: true },
  { id: 'ir', name: 'International Relations', url: 'https://indianexpress.com/section/world/feed/', on: true, englishOnly: true },
  { id: 'bbc-world', name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', on: true, englishOnly: true },
  { id: 'bbc-india', name: 'BBC India', url: 'https://feeds.bbci.co.uk/news/world/asia/india/rss.xml', on: true, englishOnly: true },
  { id: 'hindu-intl', name: 'The Hindu International', url: 'https://www.thehindu.com/news/international/feeder/default.rss', on: true, englishOnly: true },
  { id: 'ie-upsc', name: 'Indian Express UPSC Essentials', url: 'https://indianexpress.com/about/upsc-essentials/feed/', on: true, englishOnly: true }
];
export const A = () => sub('ca', { articles: [], state: {}, sources: null, updated: 0 });
const normUrl = u => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
export const SRC = () => {
  const a = A(); if (!a.sources) a.sources = DEFAULT_SOURCES.map(s => ({ ...s }));
  for (const s of a.sources) { if (s.url === 'https://www.thehindu.com/news/national/feed/') s.url = 'https://www.thehindu.com/news/national/feeder/default.rss'; if (!s.id) s.id = hash(s.url); }
  // v3.5 one-time: ADD the new English default sources (never changes or removes anything you already set up) and make every existing source English-only.
  if (!a.mig35) { const have = new Set(a.sources.map(s => normUrl(s.url))), ids = new Set(a.sources.map(s => s.id)); for (const d of DEFAULT_SOURCES) if (!have.has(normUrl(d.url)) && !ids.has(d.id)) a.sources.push({ ...d }); for (const s of a.sources) if (s.englishOnly === undefined) s.englishOnly = true; a.mig35 = true; }
  return a.sources;
};
export const ST = id => A().state[id] || (A().state[id] = {});
const strip = h => { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
export const guessCat = t => { const s = t.toLowerCase(); let best = 'Polity and Governance', n = 0; for (const [c, kw] of Object.entries(RULES)) { const k = kw.split(' ').filter(w => s.includes(w)).length; if (k > n) { n = k; best = c; } } return n ? best : 'Social Issues'; };
export const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return 'a' + (h >>> 0).toString(36); };
/** Share of Devanagari letters in a text (0..1) — used to keep English-only feeds English. */
export const devaFrac = _dv;
/** HTML → plain text that keeps paragraph breaks. */
const htmlToText = (h, base = '') => { try { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|div|h\d|li|blockquote)>|<br\s*\/?>/gi, '$&\n\n'); const seen = new Set(); d.querySelectorAll('img').forEach(im => { let u = im.getAttribute('data-src') || im.getAttribute('src') || ''; try { u = new URL(u, base || undefined).href; } catch { u = ''; } if (/^https?:\/\//i.test(u) && !BAD_IMG.test(u) && !seen.has(u)) { seen.add(u); im.replaceWith(document.createTextNode(`\n\n[[IMG:${u}]]\n\n`)); } else im.remove(); }); return (d.textContent || '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); } catch { return ''; } };
const firstImg = html => { try { const d = document.createElement('div'); d.innerHTML = String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ''); const im = d.querySelector('img[src]'); const u = im?.getAttribute('src') || ''; return /^https?:\/\//i.test(u) ? u : ''; } catch { return ''; } };
/**
 * Parses RSS/Atom. Handles feeds that list the OLDEST item first (Telegram bridges etc.): all items are read, sorted by date, and the NEWEST are kept.
 * Also picks up the thumbnail (media:content / media:thumbnail / enclosure / first <img>) and full text when the feed carries it (content:encoded).
 */
export function parseFeed(xml, src, { keep = 120 } = {}) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml'); if (doc.querySelector('parsererror')) throw new Error('The response was not a valid RSS/Atom feed.');
  const nodes = [...doc.getElementsByTagName('item'), ...doc.getElementsByTagName('entry')].slice(0, 400); const now = Date.now();
  const kid = (n, name) => [...n.children].find(c => c.nodeName.toLowerCase() === name);
  const txt = (n, ...names) => { for (const nm of names) { const c = kid(n, nm); if (c && c.textContent?.trim()) return c.textContent.trim(); } return ''; };
  let items = nodes.map((n, idx) => {
    const lk = kid(n, 'link'); const link = (lk?.getAttribute('href') && !lk.textContent?.trim() ? lk.getAttribute('href') : lk?.textContent?.trim()) || txt(n, 'guid') || '';
    const dateRaw = txt(n, 'pubdate', 'published', 'updated', 'dc:date'); const d = parseLooseDate(dateRaw); const valid = !!d;
    const rawDesc = txt(n, 'description', 'summary', 'content'); const encoded = txt(n, 'content:encoded'); let title = strip(txt(n, 'title')); const sum = strip(rawDesc || encoded);
    if (!title || /^(untitled|no title)$/i.test(title)) title = sum.slice(0, 110);
    let image = ''; for (const c of n.getElementsByTagName('*')) { const nm = c.nodeName.toLowerCase(); if ((nm === 'media:content' || nm === 'media:thumbnail' || nm === 'enclosure' || nm === 'image') && !image) { const u = c.getAttribute('url') || c.getAttribute('href') || ''; const ty = (c.getAttribute('type') || '') + (c.getAttribute('medium') || ''); if (u && (nm !== 'enclosure' || /image/i.test(ty) || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u)) && (nm !== 'media:content' || !/video|audio/i.test(ty))) image = u; } }
    if (!image) image = firstImg(encoded) || firstImg(rawDesc);
    const fullText = encoded ? htmlToText(encoded, link) : (/<p[\s>]|<br/i.test(rawDesc) && strip(rawDesc).length > 800 ? htmlToText(rawDesc, link) : '');
    const cat = guessCat(title + ' ' + sum);
    return { id: hash((link || title) + '|' + src.id), headline: title, source: src.name, sourceId: src.id, url: link.startsWith('http') ? link : '', date: valid ? d.toISOString() : new Date(now - idx * 60000).toISOString(), dateApprox: !valid, cat, summary: sum.slice(0, 700), gs: GS[cat], keywords: [], fetched: now, analysed: false, image: /^https?:\/\//i.test(image) ? image : '', full: plain(fullText).length > 700 ? fullText.slice(0, 40000) : '' };
  }).filter(a => a.headline);
  items.sort((x, y) => y.date.localeCompare(x.date));
  return items.slice(0, keep);
}
let F = { q: '', cat: '', gs: '', month: '', year: '', date: '', rel: '', flag: '', src: '' }, openId = null, busy = false;
const tried = new Set();
const dkey = x => (x.date ? dayKey(x.date) : 'Unknown');
const dlabel = k => { if (k === dayKey(Date.now())) return 'Today'; if (k === dayKey(Date.now() - 86400000)) return 'Yesterday'; return k === 'Unknown' ? 'Date unknown' : new Date(k + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }); };
export function page(ctx) {
  setC(ctx); const a = A(); const srcs = SRC(); stats().ca = { total: a.articles.length };
  const vis = a.articles.filter(x => isVisible(x, srcs)); const base = filtered(vis); const list = base.filter(x => !F.src || srcOf(x, srcs).id === F.src);
  const years = [...new Set(vis.map(x => (x.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const groups = {}; list.slice(0, 120).forEach(x => (groups[dkey(x)] ||= []).push(x)); const days = Object.keys(groups).sort().reverse();
  const cnt = id => base.filter(x => srcOf(x, srcs).id === id).length;
  ui(head('CURRENT AFFAIRS HUB', 'UPSC current affairs', `${vis.length} saved articles · ${a.updated ? 'last updated ' + new Date(a.updated).toLocaleString() : 'nothing downloaded yet'}. Articles come from the sources you enable (with source, date and original link) and stay readable offline. QUIZINOX never creates news itself.`, `<button class="u-acc" id="caFetch">${busy ? 'Fetching…' : '⟳ Fetch latest'}</button><button class="secondary" id="caPaste">＋ Paste article</button><button class="secondary" id="caSrc">⚙ Sources</button>`) +
   `<div class="nw-chips"><button class="${!F.src ? 'on' : ''}" data-src="">All <i>${base.length}</i></button>${srcs.filter(s => s.on || vis.some(x => srcOf(x, srcs).id === s.id)).map(s => `<button class="${F.src === s.id ? 'on' : ''}" data-src="${esc(s.id)}" style="--h:${hue(s.id)}"><b class="nw-dot"></b>${esc(short(s.name))} <i>${cnt(s.id)}</i></button>`).join('')}</div>` +
   `<div class="u-glass"><div class="u-form"><label>Search<input class="u-in" id="fQ" value="${esc(F.q)}" placeholder="headline, keyword…"/></label><label>Subject<select class="u-in" id="fC"><option value="">All</option>${CATS.map(c => `<option ${F.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>GS paper<select class="u-in" id="fG"><option value="">All</option>${['GS I', 'GS II', 'GS III', 'GS IV'].map(g => `<option ${F.gs === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label><label>Date<input type="date" class="u-in" id="fD" value="${F.date}"/></label><label>Month<select class="u-in" id="fM"><option value="">All</option>${[...Array(12)].map((_, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${F.month === String(i + 1).padStart(2, '0') ? 'selected' : ''}>${new Date(2000, i, 1).toLocaleString([], { month: 'long' })}</option>`).join('')}</select></label><label>Year<select class="u-in" id="fY"><option value="">All</option>${years.map(y => `<option ${F.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label><label>Relevance<select class="u-in" id="fR"><option value="">Any</option><option value="pre" ${F.rel === 'pre' ? 'selected' : ''}>Prelims</option><option value="mains" ${F.rel === 'mains' ? 'selected' : ''}>Mains</option></select></label><label>Show<select class="u-in" id="fF"><option value="">All</option>${[['bm', 'Bookmarked'], ['unread', 'Unread'], ['read', 'Read'], ['rev', 'Saved for revision']].map(([k, l]) => `<option value="${k}" ${F.flag === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div><div class="u-sub">Prelims/Mains filters use the AI analysis of an article (analyse it first); unanalysed articles are not guessed.</div></div>` +
   errHtml(srcs) +
   (days.map(k => `<div class="nw-day"><div class="nw-dayh"><h3>${dlabel(k)} <small>· ${groups[k].length}</small></h3></div>${groups[k].map(art).join('')}</div>`).join('') + (list.length > 120 ? `<div class="u-sub">Showing 120 of ${list.length} — narrow the filters.</div>` : '') || `<div class="u-glass">${empty('📰', vis.length ? 'No article matches the filters' : 'No articles yet', vis.length ? '' : 'Tap “Fetch latest” to download from your enabled sources, or paste an article.')}</div>`));
  wire();
}
function filtered(vis) {
  const a = A(); const q = F.q.toLowerCase(); return vis.filter(x => { const s = a.state[x.id] || {}; if (q && !(x.headline + ' ' + x.summary + ' ' + (x.keywords || []).join(' ')).toLowerCase().includes(q)) return false; if (F.cat && x.cat !== F.cat) return false; if (F.gs && !(x.gs || '').includes(F.gs)) return false; if (F.date && !(x.date || '').startsWith(F.date)) return false; if (F.month && (x.date || '').slice(5, 7) !== F.month) return false; if (F.year && (x.date || '').slice(0, 4) !== F.year) return false; if (F.rel === 'pre' && !x.prelims) return false; if (F.rel === 'mains' && !x.mains) return false; if (F.flag === 'bm' && !s.bm) return false; if (F.flag === 'unread' && s.read) return false; if (F.flag === 'read' && !s.read) return false; if (F.flag === 'rev' && !s.rev) return false; return true; }).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
}
const hero = x => (x.image ? `<img class="nw-hero" src="${esc(x.image)}" alt="" ${imgAttr}/>` : '');
function art(x) {
  const s = ST(x.id), open = openId === x.id, srcs = SRC(), sr = srcOf(x, srcs);
  return `<div class="ca-wrap" data-w="${x.id}"><article class="nw-card ${s.read ? '' : 'unread'}" data-a="${x.id}" style="--h:${hue(sr.id)}"><div class="nw-text"><div class="nw-meta">${metaHtml(x, srcs)}${s.read ? '' : '<i class="nw-new"></i>'}${s.bm ? '<span>★</span>' : ''}</div><h4>${esc(x.headline)}</h4>${x.summary ? `<p>${esc(x.summary)}</p>` : ''}<div class="nw-tags"><span>${esc(x.cat)}</span>${x.gs ? `<span>${esc(x.gs)}</span>` : ''}${x.full ? '<span>full text</span>' : ''}${x.analysed ? '<span>AI-analysed</span>' : ''}${s.rev ? '<span>Revision</span>' : ''}</div></div>${x.image ? `<img class="nw-thumb" src="${esc(x.image)}" alt="" loading="lazy" ${imgAttr}/>` : ''}</article>${open ? panel(x, s) : ''}</div>`;
}
function panel(x, s) {
  return `<div class="ca-panel"><div data-hero="${x.id}">${hero(x)}</div><div class="nw-body" data-body="${x.id}">${bodyHtml(x)}</div><div class="u-sub" data-msg="${x.id}">${!x.full && x.url ? '<span class="dots"><span></span><span></span><span></span></span> Loading the full article…' : ''}</div>
  <div class="u-row" style="margin:10px 0">${x.url ? `<a class="secondary btn-like" href="${esc(x.url)}" target="_blank" rel="noopener">Open original ↗</a>` : ''}<button class="secondary" data-bm="${x.id}">${s.bm ? '★ Bookmarked' : '☆ Bookmark'}</button><button class="secondary" data-rd="${x.id}">${s.read ? 'Mark unread' : '✓ Mark read'}</button><button class="secondary" data-rv="${x.id}">${s.rev ? 'Remove from revision' : '↻ Save for revision'}</button><button class="secondary" data-open="${x.id}">Collapse</button></div>${detail(x, s)}</div>`;
}
function detail(x, s) {
  const sec = (t, v) => v ? `<h5>${t}</h5><div>${Array.isArray(v) ? `<ul>${v.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : esc(v)}</div>` : '';
  return `<div class="u-det" style="padding:12px" open><div class="u-body" style="padding:0">${x.analysed ? `${sec('Detailed explanation', x.detail)}${sec('Important facts', x.facts)}${sec('Background', x.background)}${sec('Prelims relevance', x.prelims)}${sec('Mains relevance', x.mains)}${sec('Related GS paper', x.gs)}${sec('Keywords', (x.keywords || []).join(', '))}<div class="u-sub">Generated by AI strictly from the retrieved text above — verify against the original article.</div>` : `<div class="u-sub">${hasAI() ? '“Analyse with AI” reads the article text above and builds the explanation, facts, background and relevance from that text alone.' : 'AI is not set up, so only the article text is available.'}</div>`}
   <h5>Your notes</h5><textarea class="u-in" data-note="${x.id}" placeholder="Personal notes…">${esc(s.note || '')}</textarea>
   <div class="u-row" style="margin-top:8px"><button class="u-acc" data-an="${x.id}">✦ ${x.analysed ? 'Re-analyse' : 'Analyse with AI'}</button><button class="secondary" data-fc="${x.id}">🃏 Facts → flashcards</button><button class="secondary" data-qz="${x.id}">▶ Practice questions</button><button class="textbtn" style="color:#ff9eac" data-del="${x.id}">Remove</button></div></div></div>`;
}
async function loadOpen(x) {
  if (!x.url || tried.has(x.id) || (x.full && x.full.length >= 1200)) return; tried.add(x.id);
  const done = msg => { if (openId !== x.id) return; const b = document.querySelector(`[data-body="${x.id}"]`), h = document.querySelector(`[data-hero="${x.id}"]`), m = document.querySelector(`[data-msg="${x.id}"]`); if (b) b.innerHTML = bodyHtml(x); if (h && !h.innerHTML.trim()) h.innerHTML = hero(x); if (m) m.innerHTML = msg || ''; };
  try { await loadArticle(x, persist); done(''); } catch (e) { done(`<span class="red-text">✕ ${esc(e.message)}</span> <button class="secondary" id="caRetry">Retry</button>`); document.getElementById('caRetry')?.addEventListener('click', () => { tried.delete(x.id); const m = document.querySelector(`[data-msg="${x.id}"]`); if (m) m.innerHTML = '<span class="dots"><span></span><span></span><span></span></span> Loading the full article…'; loadOpen(x); }); }
}
function wire() {
  const bind = (id, k) => { const e = $(id); e.onchange = () => { F[k] = e.value; page(C); }; };
  [['#fC', 'cat'], ['#fG', 'gs'], ['#fD', 'date'], ['#fM', 'month'], ['#fY', 'year'], ['#fR', 'rel'], ['#fF', 'flag']].forEach(([i, k]) => bind(i, k));
  const q = $('#fQ'); q.oninput = () => { F.q = q.value.trim(); const p = q.selectionStart; page(C); const n = $('#fQ'); n.focus(); n.setSelectionRange(p, p); };
  $('#caFetch').onclick = fetchAll; $('#caPaste').onclick = pasteArticle; $('#caSrc').onclick = () => import('../studio/pib.js').then(m => m.sources(C, () => page(C)));
  $$('[data-src]').forEach(b => b.onclick = () => { F.src = b.dataset.src; page(C); });
  wireErr(document, SRC(), () => page(C), persist);
  const get = id => A().articles.find(x => x.id === id);
  $$('.nw-card[data-a]').forEach(r => r.onclick = e => { if (e.target.closest('a,button,input,textarea')) return; const id = r.dataset.a; openId = openId === id ? null : id; if (openId) { ST(openId).read = true; persist(); } page(C); if (openId) { const w = document.querySelector(`[data-w="${openId}"]`); w?.scrollIntoView({ block: 'nearest' }); loadOpen(get(openId)); } });
  $$('[data-open]').forEach(b => b.onclick = () => { openId = null; page(C); });
  $$('[data-bm]').forEach(b => b.onclick = () => { const s = ST(b.dataset.bm); s.bm = !s.bm; persist(); page(C); });
  $$('[data-rd]').forEach(b => b.onclick = () => { const s = ST(b.dataset.rd); s.read = !s.read; persist(); page(C); });
  $$('[data-rv]').forEach(b => b.onclick = () => { const s = ST(b.dataset.rv); s.rev = !s.rev; persist(); page(C); });
  $$('[data-note]').forEach(t => t.onchange = () => { ST(t.dataset.note).note = t.value; persist(); toast('Note saved ✓'); });
  $$('[data-an]').forEach(b => b.onclick = () => analyse(get(b.dataset.an), b));
  $$('[data-fc]').forEach(b => b.onclick = () => { const x = get(b.dataset.fc); const facts = x.facts?.length ? x.facts : []; if (!facts.length) return toast('Analyse the article first — flashcards are made from its verified facts, not invented.'); const r = addCardsToDeck('Current Affairs', facts.map(f => ({ front: `${x.headline.slice(0, 100)} — key fact?`, back: f, upsc: x.prelims || '', rel: x.cat })), 'Current Affairs'); toast(`${r.added} cards added to “Current Affairs” ✓`); });
  $$('[data-qz]').forEach(b => b.onclick = () => { const x = get(b.dataset.qz); const text = [x.headline, x.summary, plain(x.full || '').slice(0, 6000), x.detail, (x.facts || []).join('\n'), x.background].filter(Boolean).join('\n\n'); if (text.length < 120) return toast('Not enough article text to build questions — open the article so its full text loads, or paste the full article.'); if (!hasAI()) { toast('Add an AI key in Settings first'); return C.setTab('settings'); } C.aiGenerator({ source: 'paste', sourceText: text, subject: x.cat, types: ['mcq', 'statement'], count: 5 }); });
  $$('[data-del]').forEach(b => b.onclick = async () => { if (await C.confirmBox('Remove article?', 'It will be removed from this device.', 'Remove', true)) { const a = A(); a.articles = a.articles.filter(x => x.id !== b.dataset.del); delete a.state[b.dataset.del]; if (openId === b.dataset.del) openId = null; persist(); page(C); } });
}
async function fetchAll() {
  if (busy) return; busy = true; page(C); let r; const m = await import('../studio/pib.js');
  if (!SRC().some(s => s.on)) { busy = false; toast('Enable at least one source under ⚙ Sources'); return page(C); }
  try { r = await m.fetchAll(C, () => { if (!openId) page(C); }); } catch (e) { r = { added: 0, per: [{ error: e.message }] }; }
  busy = false; page(C); const bad = r.per.filter(p => p.error);
  toast(r.added ? `${r.added} new articles saved ✓${bad.length ? ` · ${bad.length} source(s) failed (see ⚠)` : ''}` : bad.length && bad.length === r.per.length ? '✕ ' + bad[0].error : 'Already up to date');
}
async function analyse(x, btn) {
  if (!hasAI()) { toast('Add an AI key (or sign in) in Settings first'); return C.setTab('settings'); }
  btn.disabled = true; btn.textContent = 'Reading article…'; let text = x.summary || '', full = false;
  if (!x.full && x.url) { try { await loadArticle(x, persist); } catch { /* fall back to the feed summary */ } }
  { const ft = plain(x.full || ''); if (ft.length > text.length + 200) { text = ft.slice(0, 9000); full = true; } }
  if (text.length < 80) { btn.disabled = false; btn.textContent = '✦ Analyse with AI'; return toast('Too little text to analyse. Paste the full article instead.'); }
  try {
    const r = await ask(`Analyse this current-affairs item for UPSC using ONLY the text below. If something is not in the text, leave it empty — do not add outside facts, numbers or quotes.\nHEADLINE: ${x.headline}\nSOURCE: ${x.source} (${x.date || 'date unknown'})\nTEXT${full ? '' : ' (feed summary only)'}:\n${text}\n\nReturn ONLY JSON: {"category":"one of ${CATS.join(' | ')}","detail":"clear explanation, 6-10 lines","facts":["important fact from the text",...],"background":"background if present in text","prelims":"prelims relevance","mains":"mains relevance with angle","gs":"GS I|GS II|GS III|GS IV","keywords":["..."]}`, { json: true, system: SYSTEM_UPSC, maxTokens: 2200 });
    const j = C.AI.parseJsonLoose(r.text); const s = v => (typeof v === 'string' ? v.trim() : ''); const arr = v => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 12) : []);
    Object.assign(x, { analysed: true, analysedFrom: full ? 'full article text' : 'feed summary', detail: s(j.detail), facts: arr(j.facts), background: s(j.background), prelims: s(j.prelims), mains: s(j.mains), keywords: arr(j.keywords).slice(0, 10), gs: s(j.gs) || x.gs, cat: CATS.includes(j.category) ? j.category : x.cat });
    persist(); toast('Analysis saved ✓');
  } catch (e) { toast('✕ ' + e.message); }
  page(C);
}
function pasteArticle() {
  const { el, close } = C.modal(`<div class="eyebrow">ADD ARTICLE</div><h2>Paste an article</h2><p>Use this when a source cannot be fetched. Add the real source and date so attribution stays honest.</p><label class="u-sub">Headline</label><input class="u-in" id="pH"/><div class="u-form"><label>Source<input class="u-in" id="pS" placeholder="e.g. PIB / The Hindu"/></label><label>Published<input type="date" class="u-in" id="pD"/></label><label>Original link<input class="u-in" id="pU" placeholder="https://…"/></label></div><label class="u-sub">Article text</label><textarea class="u-in" id="pT" style="min-height:160px"></textarea><div class="dialog-actions"><button class="secondary" data-c>Cancel</button><button class="primary" data-s>Save</button></div>`, { wide: true });
  $('[data-c]', el).onclick = close; $('[data-s]', el).onclick = () => { const h = $('#pH', el).value.trim(), t = $('#pT', el).value.trim(); if (!h || t.length < 40) return toast('Headline and some article text are needed'); const cat = guessCat(h + ' ' + t); A().articles.push({ id: 'm' + uid().slice(0, 8), headline: h, source: $('#pS', el).value.trim() || 'Added manually', url: $('#pU', el).value.trim(), date: $('#pD', el).value ? new Date($('#pD', el).value).toISOString() : '', cat, summary: t.slice(0, 1800), gs: GS[cat], keywords: [], fetched: Date.now(), analysed: false, manual: true }); persist(); close(); page(C); };
}
