// Fetch text from a URL so that it works on Android (native HTTP), Windows (Electron main process) and browsers (CORS permitting).
// v3.5: LAYERED FALLBACK. 1) direct request (several browser/feed-reader identities), 2) if the site refuses (401/403/429/5xx/SSL/network) the same
// address is retried through public relay services (RSS-to-JSON, AllOrigins, CorsProxy, CodeTabs). The relay that worked is remembered per site.
// A feed is only accepted if it really looks like RSS/Atom, so a login/blocked HTML page can never be mistaken for news.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
const UA = {
  mobile: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  reader: 'Mozilla/5.0 (compatible; QUIZINOX-Reader/3.5; RSS reader)'
};
const native = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const hdr = (variant, url) => { const o = { 'User-Agent': UA[variant] || UA.desktop, Accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, text/html;q=0.8, */*;q=0.5', 'Accept-Language': 'en-IN,en;q=0.9', 'Cache-Control': 'no-cache', Pragma: 'no-cache' }; try { o.Referer = new URL(url).origin + '/'; } catch { /* */ } return o; };
const httpErr = (status, msg) => { const e = new Error(msg || `HTTP ${status}`); e.status = status; return e; };
const looksFeed = t => /<(rss|feed|rdf:RDF)[\s>]/i.test(String(t).slice(0, 4000));
const isFeedUrl = u => /rss|feed|\.xml|atom|RssMain/i.test(u);
const fetchedOK = (kind, t) => (kind === 'feed' ? looksFeed(t) : typeof t === 'string' && t.length > 300 && /</.test(t));

/** One direct request (no fallback). Native tries 3 identities; Electron does the same inside the main process. */
async function direct(url, timeout) {
  if (native()) {
    let last;
    for (const v of ['mobile', 'desktop', 'reader']) {
      try {
        const res = await CapacitorHttp.get({ url, responseType: 'text', readTimeout: timeout, connectTimeout: 15000, headers: hdr(v, url) });
        if (res.status >= 400) throw httpErr(res.status);
        return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      } catch (e) { last = e; if (e.status && ![401, 403, 406, 429, 451].includes(e.status)) break; }
    }
    throw last;
  }
  if (window.quizinoxNet?.fetchText) { const r = await window.quizinoxNet.fetchText(url); if (!r.ok) throw httpErr(r.status, r.error || `HTTP ${r.status}`); return r.text; }
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
  try { const res = await fetch(url, { signal: ctl.signal, cache: 'no-store', headers: { Accept: 'application/rss+xml, application/xml, text/xml, text/html, */*' } }); if (!res.ok) throw httpErr(res.status); return await res.text(); }
  finally { clearTimeout(t); }
}

/* ---------- relays (only used when the direct request fails) ---------- */
const xmlEsc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cdata = s => `<![CDATA[${String(s ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
/** rss2json answers with JSON — rebuild a normal RSS document so the one feed parser handles every case. */
function jsonToRss(txt) {
  const j = JSON.parse(txt); if (j.status !== 'ok' || !Array.isArray(j.items)) throw new Error(j.message || 'relay refused');
  const items = j.items.map(i => {
    const d = i.pubDate ? new Date(String(i.pubDate).replace(' ', 'T') + 'Z') : null; const img = i.thumbnail || i.enclosure?.link || '';
    return `<item><title>${cdata(i.title)}</title><link>${xmlEsc(i.link)}</link><guid>${xmlEsc(i.guid || i.link)}</guid>${d && !isNaN(d) ? `<pubDate>${d.toUTCString()}</pubDate>` : ''}<description>${cdata(i.description)}</description>${i.content ? `<content:encoded>${cdata(i.content)}</content:encoded>` : ''}${img ? `<enclosure url="${xmlEsc(img)}" type="image/jpeg"/>` : ''}</item>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>${xmlEsc(j.feed?.title || '')}</title>${items}</channel></rss>`;
}
const RELAYS = [
  { id: 'rss2json', feedOnly: true, url: u => `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(u)}`, conv: jsonToRss },
  { id: 'allorigins', url: u => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}` },
  { id: 'corsproxy', url: u => `https://corsproxy.io/?url=${encodeURIComponent(u)}` },
  { id: 'codetabs', url: u => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` }
];
const good = new Map(); // host -> { relay, at }
async function viaRelays(url, kind, timeout, first) {
  const list = RELAYS.filter(r => kind === 'feed' || !r.feedOnly); if (first) list.sort((a, b) => (b.id === first) - (a.id === first));
  let last;
  for (const r of list) {
    try { let t = await direct(r.url(url), Math.min(timeout, 20000)); if (r.conv) t = r.conv(t); if (!fetchedOK(kind, t)) throw new Error('relay returned something else'); good.set(host(url), { relay: r.id, at: Date.now() }); return t; }
    catch (e) { last = e; }
  }
  throw last || new Error('no relay worked');
}

/** Turn technical errors into one clear sentence (the code stays visible). */
export function explainError(e, url = '') {
  const m = String(e?.message || e || ''); const s = e?.status || (m.match(/HTTP (\d{3})/) || [])[1] | 0; const h = host(url);
  if (e?.name === 'AbortError' || /too long|timed? ?out|ETIMEDOUT/i.test(m)) return 'The source took too long to respond (HTTP timeout). Try again.';
  if (/ERR_SSL|CERT/i.test(m)) return `The site asked for a security certificate (${m.match(/ERR_[A-Z_]+/)?.[0] || 'SSL'}). Relays were tried too — this address may need to be replaced.`;
  if (s === 402 || /rss\.app|feedburner|fetchrss/i.test(h) && s >= 400) return `HTTP ${s || 402} — this feed service needs an active paid plan or has expired. Replace the address with a working RSS link.`;
  if (s === 401 || s === 403) return `HTTP ${s} — the site refuses automated readers. Direct and relay attempts both failed; try again later or use another feed address.`;
  if (s === 404 || s === 410) return `HTTP ${s} — this feed address no longer exists. Replace it under ⚙ Sources.`;
  if (s === 429) return 'HTTP 429 — too many requests; the site asked to slow down. Wait a few minutes and refresh.';
  if (s >= 500) return `HTTP ${s} — the site is having problems right now. Try again later.`;
  if (/not a valid RSS|not.*feed/i.test(m)) return 'The address did not return an RSS/Atom feed (it may be a web page). Replace it with the site’s real RSS link.';
  if (/offline/i.test(m)) return m;
  if (/Failed to fetch|NetworkError|Load failed|ERR_/i.test(m)) return 'The source is unreachable or blocked. Check your internet; the app also tried relay services.';
  return m || 'Could not fetch';
}

export async function fetchText(url, { timeout = 25000, retries = 1, kind } = {}) {
  if (!/^https?:\/\//i.test(url)) throw new Error('Only http(s) addresses are supported.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline. Downloaded articles stay available; fetching needs internet.');
  kind ||= isFeedUrl(url) ? 'feed' : 'page'; const mem = good.get(host(url)); const preferRelay = mem && Date.now() - mem.at < 30 * 60e3;
  let first;
  if (preferRelay) { try { return await viaRelays(url, kind, timeout, mem.relay); } catch (e) { first = e; } }
  for (let i = 0; i <= retries; i++) {
    try { const t = await direct(url, timeout); if (kind === 'feed' && !looksFeed(t)) throw new Error('The response was not a valid RSS/Atom feed.'); return t; }
    catch (e) { first = first || e; if (e.status && e.status < 500 && ![429, 403, 401].includes(e.status)) break; if (i < retries) await sleep(600 * (i + 1)); }
  }
  const err = first; // direct failed → relays (not for dead/paid addresses: a relay cannot fix those)
  if (!preferRelay && ![402, 404, 410].includes(err?.status)) { try { return await viaRelays(url, kind, timeout); } catch { /* report the original reason */ } }
  const out = new Error(explainError(err, url)); out.status = err?.status; throw out;
}
