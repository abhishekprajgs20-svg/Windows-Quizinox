// Shared helpers for the two Current Affairs screens (v3.5): full-article extraction with images, source/date labels,
// dismissible fetch-error banners, English-only filter and a self-healing image loader.
import { fetchText } from './net.js';
export const devaFrac = t => { const L = String(t || '').match(/\p{L}/gu) || []; if (!L.length) return 0; return L.filter(c => /[\u0900-\u097F]/.test(c)).length / L.length; };
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const hue = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
export const short = n => String(n || '').split(/\s[—–-]\s/)[0].replace(/\(RSS\)/i, '').trim() || 'Source';
export const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); if (!iso || isNaN(m)) return ''; if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; if (m < 1440) return Math.round(m / 60) + ' h ago'; if (m < 10080) return Math.round(m / 1440) + ' d ago'; return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
export const srcOf = (x, srcs) => srcs.find(s => s.id === x.sourceId) || srcs.find(s => (x.source || '').startsWith(short(s.name))) || { id: x.sourceId || 'other', name: x.source || 'Other' };
/** English-only: hide Devanagari-heavy items unless that source explicitly allows other languages. */
export const isVisible = (x, srcs) => { if (!x.headline) return false; const s = srcOf(x, srcs); if (s.englishOnly === false) return true; return devaFrac((x.headline || '') + ' ' + (x.summary || '')) < 0.25; };
/** "Source · 11 Dec 2026, 10:42 AM · 3 h ago" — shown on every article, whatever its source. */
export function metaHtml(x, srcs, dot = true) {
  const sr = srcOf(x, srcs); const abs = x.date ? new Date(x.date).toLocaleString([], x.dateApprox ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'date not given';
  return `<span class="nw-src">${dot ? '<b class="nw-dot"></b>' : ''}${escH(short(sr.name))}</span><span>${escH(abs)}${x.dateApprox ? ' (fetched)' : ''}</span>${x.date ? `<span>${escH(ago(x.date))}</span>` : ''}`;
}
/* ---------- images ---------- */
if (typeof window !== 'undefined') window.__nwImg = el => { if (!el.dataset.r && /^https?:/i.test(el.src)) { el.dataset.r = '1'; el.referrerPolicy = 'no-referrer'; el.src = 'https://images.weserv.nl/?w=900&output=jpg&url=' + encodeURIComponent(el.getAttribute('src').replace(/^https?:\/\//i, '')); } else el.remove(); };
export const imgAttr = 'referrerpolicy="no-referrer" onerror="window.__nwImg&&window.__nwImg(this)"';
/* ---------- body text with inline image markers: [[IMG:url|caption]] ---------- */
export const plain = t => String(t || '').replace(/\[\[IMG:[^\]]*\]\]/g, '').replace(/\n{3,}/g, '\n\n').trim();
const sameImg = (a, b) => { const n = u => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').split('?')[0]; return n(a) && n(a) === n(b); };
export function bodyHtml(x) {
  const t = x.full || ''; if (!t) return `<p>${escH(x.summary || '(no summary in the feed)')}</p>`;
  return t.split(/\n{2,}/).map(p => { const m = p.trim().match(/^\[\[IMG:([^|\]]+)(?:\|([^\]]*))?\]\]$/); if (m) return sameImg(m[1], x.image) ? '' : `<figure class="nw-fig"><img src="${escH(m[1])}" alt="" loading="lazy" ${imgAttr}/>${m[2] ? `<figcaption>${escH(m[2])}</figcaption>` : ''}</figure>`; return `<p>${escH(p)}</p>`; }).join('');
}
/* ---------- extraction ---------- */
export const BAD_IMG = /logo|icon|sprite|avatar|pixel|tracking|blank|spacer|1x1|banner-ad|\/ads?\/|doubleclick|emoji|share|whatsapp|facebook|twitter|\.svg(\?|$)|\.gif(\?|$)/i;
function bestSrc(img, base) {
  let u = img.getAttribute('data-src') || img.getAttribute('data-original') || img.getAttribute('data-lazy-src') || '';
  const ss = img.getAttribute('srcset') || img.getAttribute('data-srcset') || '';
  if (ss) { const c = ss.split(',').map(p => p.trim().split(/\s+/)).filter(p => p[0]).map(p => ({ u: p[0], w: parseInt(p[1]) || 0 })).sort((a, b) => b.w - a.w)[0]; if (c && !u) u = c.u; }
  u = u || img.getAttribute('src') || ''; if (!u || u.startsWith('data:')) return '';
  try { return new URL(u, base).href; } catch { return ''; }
}
export function parseLooseDate(raw) {
  if (!raw) return null; let s = String(raw).trim().replace(/\bIST\b/i, '+0530').replace(/\bUTC\b/i, 'GMT'); let d = /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}/.test(s) ? new Date(NaN) : new Date(s);
  if (isNaN(d)) { const m = s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[ T]+(\d{1,2}):(\d{2}))?/); if (m) d = new Date(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}T${(m[4] || '12').padStart(2, '0')}:${m[5] || '00'}:00+05:30`); }
  return isNaN(d) ? null : d;
}
export function extract(html, url) {
  const doc = new DOMParser().parseFromString(html, 'text/html'); const meta = (sel, at = 'content') => doc.querySelector(sel)?.getAttribute(at) || '';
  let image = meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]') || meta('meta[property="og:image:url"]'); try { if (image) image = new URL(image, url).href; } catch { /* */ }
  let text = '', date = meta('meta[property="article:published_time"]') || meta('meta[name="publish-date"]') || meta('meta[itemprop="datePublished"]') || meta('time[datetime]', 'datetime');
  for (const sc of doc.querySelectorAll('script[type="application/ld+json"]')) { try { const j = JSON.parse(sc.textContent); const arr = Array.isArray(j) ? j : j['@graph'] || [j]; for (const o of arr) { const b = o && (o.articleBody || (o.mainEntityOfPage && o.mainEntityOfPage.articleBody)); if (b && b.length > text.length) text = String(b); if (o && o.datePublished && !date) date = o.datePublished; if (!image && o && o.image) { const im = Array.isArray(o.image) ? o.image[0] : o.image; image = typeof im === 'string' ? im : im?.url || ''; } } } catch { /* */ } }
  text = text.replace(/<\/(p|div|h\d|li)>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').trim();
  doc.querySelectorAll('script,style,nav,header,footer,aside,form,noscript,iframe,.related,.share,.social,[class*="comment"],[class*="newsletter"],[class*="subscribe"],[class*="advert"],[class*="sidebar"],[id*="comment"]').forEach(n => n.remove());
  const root = doc.querySelector('.innner-page-main-about-us-content-right-part,#PressReleaseBody,.contentdiv,[itemprop="articleBody"],article,.articlebody,.story-details,.full-details,.article-body,.post-content,.entry-content,main') || doc.body;
  // images inside the article body become markers in reading order
  const imgs = []; const seenI = new Set();
  for (const f of [...root.querySelectorAll('figure,img')]) {
    if (!f.isConnected) continue; const im = f.tagName === 'IMG' ? f : f.querySelector('img'); if (!im) { f.remove(); continue; }
    const u = bestSrc(im, url); const w = parseInt(im.getAttribute('width')) || 999, h = parseInt(im.getAttribute('height')) || 999; const key = u.split('?')[0];
    const cap = (f.tagName === 'FIGURE' ? f.querySelector('figcaption')?.textContent : im.getAttribute('alt') || '') || ''; const caption = cap.replace(/[\[\]|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
    if (!u || BAD_IMG.test(u) || w < 120 || h < 80 || seenI.has(key)) { f.remove(); continue; }
    seenI.add(key); imgs.push(u); const p = doc.createElement('p'); p.textContent = `[[IMG:${u}${caption ? '|' + caption : ''}]]`; f.replaceWith(p);
  }
  const paras = [...new Set([...root.querySelectorAll('p,li,h2,h3,h4,blockquote')].map(n => (n.textContent || '').replace(/\s+/g, ' ').trim()).filter(t => t.length > 35 || t.startsWith('[[IMG:')))];
  const dom = paras.join('\n\n'); const domText = plain(dom);
  if (domText.length >= Math.max(300, text.length * 0.6)) text = dom; else if (text.length < 300) text = dom.length >= text.length ? dom : text;
  if (plain(text).length < 300) text = (root.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (!/\[\[IMG:/.test(text) && imgs.length) { const ps = text.split(/\n{2,}/); const add = imgs.filter(u => !sameImg(u, image)).slice(0, 4).map(u => `[[IMG:${u}]]`); if (add.length) { ps.splice(Math.min(2, ps.length), 0, ...add); text = ps.join('\n\n'); } }
  const mEl = [...doc.querySelectorAll('h1,h2,h3,h4,strong,b,span,p,div,a')].map(n => (n.textContent || '').replace(/\s+/g, ' ').trim()).find(t => t.length < 80 && /^(Ministry|Department) of /i.test(t));
  if (!date) { const m = (doc.body?.textContent || html).match(/Posted On:\s*([0-9]{1,2}\s+[A-Za-z]{3,9}\s+[0-9]{4})\s*(?:([0-9]{1,2}:[0-9]{2})\s*([AP]M))?/i); if (m) date = `${m[1]} ${m[2] ? m[2] + ' ' + m[3] : '12:00 PM'} GMT+0530`; }
  const d = parseLooseDate(date);
  return { text: text.slice(0, 60000), image, ministry: mEl || '', date: d ? d.toISOString() : '', images: imgs.length };
}
/** Downloads the whole article (text + images + exact date). Throws a readable error if the page cannot be read. */
export async function loadArticle(a, save) {
  if (!a.url) throw new Error('This item has no link to read from.'); const r = extract(await fetchText(a.url, { kind: 'page' }), a.url);
  if (plain(r.text).length < 250) throw new Error('The full text could not be read from this page (paywall, login or a changed layout). Open the original link.');
  if (plain(r.text).length > plain(a.full || '').length || (!/\[\[IMG:/.test(a.full || '') && /\[\[IMG:/.test(r.text))) a.full = r.text; if (r.image && !a.image) a.image = r.image; if (r.ministry && !a.ministry) a.ministry = r.ministry;
  if (r.date && (a.dateApprox || !a.date)) { a.date = r.date; a.dateApprox = false; } a.fullAt = Date.now(); save?.(); return a;
}
/** Background: quietly download the full text/images of the newest items so they are ready (and readable offline). */
export async function prefetchFull(items, save, max = 24, par = 3) {
  const q = items.filter(x => x.url && (!x.full || x.full.length < 1200) && !x.fullTried).slice(0, max); let i = 0, ok = 0;
  await Promise.all(Array.from({ length: par }, async () => { while (i < q.length) { const x = q[i++]; x.fullTried = Date.now(); try { await loadArticle(x); ok++; } catch { /* the reader retries on demand */ } } }));
  if (ok) save?.(); return ok;
}
/* ---------- fetch-error banners (dismissible) ---------- */
export function errHtml(srcs) {
  const bad = srcs.filter(s => s.on && s.last?.error && !s.last.hidden); if (!bad.length) return '';
  return bad.map(s => `<div class="nw-err"><span>⚠ <b>${escH(short(s.name))}</b>: ${escH(s.last.error)}</span><button class="nw-x" data-errx="${escH(s.id)}" title="Hide this message" aria-label="Hide">✕</button></div>`).join('') + (bad.length > 1 ? '<div class="nw-errall"><button class="textbtn" data-errall>Hide all messages</button></div>' : '');
}
export function wireErr(root, srcs, rerender, save) {
  root.querySelectorAll('[data-errx]').forEach(b => b.onclick = e => { e.stopPropagation(); const s = srcs.find(z => z.id === b.dataset.errx); if (s?.last) { s.last.hidden = true; save(); } rerender(); });
  root.querySelectorAll('[data-errall]').forEach(b => b.onclick = () => { srcs.forEach(s => { if (s.last?.error) s.last.hidden = true; }); save(); rerender(); });
}
