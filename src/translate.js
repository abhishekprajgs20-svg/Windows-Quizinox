// QUIZINOX translation engine (v3.8) — one engine for the quiz translator, the Translator tab and the TXT/PDF tool.
// TRANSPORT: Android → native HTTP (CapacitorHttp, no WebView/CORS limits) · Windows → Electron main-process HTTP (IPC, no CORS) · browser → fetch.
// PROVIDERS (tried in order of health; a failing one is paused for a while and the next one is used automatically):
//   1) Microsoft Edge translator (true batch API, very fast, 100+ languages)   2) Google "gtx"   3) Google "dict-chrome-ex" (true batch)
//   4) Lingva (Google front-end)   5) MyMemory (last resort, short texts)
// Every request has a timeout, bad answers are rejected (wrong count / empty text), long texts are chunked and nothing finished is lost.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
const SEP = 'ZXQLINESEPZX', SEP_RE = /\s*Z\s*X\s*Q\s*L\s*I\s*N\s*E\s*S\s*E\s*P\s*Z\s*X\s*/i;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const native = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };
const encLen = s => encodeURIComponent(s).length;
class HttpError extends Error { constructor(m, status = 0) { super(m); this.status = status; } }
/* ---------------- transport ---------------- */
async function http({ url, method = 'GET', headers = {}, body, timeout = 15000 }) {
  const guard = (p) => Promise.race([p, sleep(timeout + 2500).then(() => { throw new HttpError('The translation service took too long to answer', 0); })]);
  if (native()) {
    const o = { url, method, headers: { Accept: 'application/json, text/plain, */*', ...headers }, readTimeout: timeout, connectTimeout: 12000, responseType: 'text' }; if (body !== undefined) o.data = body;
    const r = await guard(CapacitorHttp.request(o)); return { status: r.status, text: typeof r.data === 'string' ? r.data : JSON.stringify(r.data) };
  }
  if (typeof window !== 'undefined' && window.quizinoxNet?.http) { const r = await guard(window.quizinoxNet.http({ url, method, headers, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)), timeout })); if (r.error && !r.status) throw new HttpError(r.error, 0); return { status: r.status, text: r.text || '' }; }
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  try { const r = await fetch(url, { method, headers, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)), signal: ctl.signal }); return { status: r.status, text: await r.text() }; }
  catch (e) { throw new HttpError(e.name === 'AbortError' ? 'The translation service took too long to answer' : 'Network blocked or unreachable', 0); } finally { clearTimeout(t); }
}
const getJSON = async spec => { const r = await http(spec); if (r.status >= 400) throw new HttpError('Translation service HTTP ' + r.status, r.status); try { return JSON.parse(r.text); } catch { throw new HttpError('Unexpected translation response', 0); } };
const qs = p => Object.entries(p).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
/* ---------------- language-code helpers ---------------- */
const MS = { 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant', iw: 'he', jw: 'jv', 'mni-Mtei': 'mni', gom: 'gom', fil: 'fil', tl: 'fil' };
const msCode = c => MS[c] || c;
const guessSl = t => (/[\u0900-\u097F]/.test(t) ? 'hi' : /[\u0980-\u09FF]/.test(t) ? 'bn' : /[\u0B80-\u0BFF]/.test(t) ? 'ta' : /[\u0600-\u06FF]/.test(t) ? 'ar' : 'en');
/* ---------------- providers ---------------- */
let msTok = { t: '', at: 0 };
const P = {
  ms: {
    id: 'ms', name: 'Microsoft Edge', timeout: 14000, batch: true,
    async run(items, sl, tl) {
      if (!msTok.t || Date.now() - msTok.at > 8 * 60e3) { const r = await http({ url: 'https://edge.microsoft.com/translate/auth', timeout: 9000 }); if (r.status >= 400 || !r.text || r.text.length < 40) throw new HttpError('Microsoft translator sign-in failed', r.status); msTok = { t: r.text.trim(), at: Date.now() }; }
      const url = `https://api-edge.cognitive.microsofttranslator.com/translate?${qs({ ...(sl && sl !== 'auto' ? { from: msCode(sl) } : {}), to: msCode(tl), 'api-version': '3.0', textType: 'plain' })}`;
      const r = await http({ url, method: 'POST', headers: { Authorization: 'Bearer ' + msTok.t, 'Content-Type': 'application/json' }, body: items.map(Text => ({ Text })), timeout: 14000 });
      if (r.status === 401 || r.status === 403) { msTok = { t: '', at: 0 }; throw new HttpError('Microsoft translator refused the request', r.status); }
      if (r.status >= 400) throw new HttpError('Microsoft translator HTTP ' + r.status, r.status);
      let d; try { d = JSON.parse(r.text); } catch { throw new HttpError('Unexpected translation response', 0); }
      if (!Array.isArray(d) || d.length !== items.length) throw new HttpError('Unexpected translation response', 0);
      return { out: d.map(x => x?.translations?.[0]?.text ?? ''), det: d[0]?.detectedLanguage?.language };
    }
  },
  gtx: {
    id: 'gtx', name: 'Google', timeout: 14000, batch: true,
    async run(items, sl, tl) {
      const one = async q => { const d = await getJSON({ url: 'https://translate.googleapis.com/translate_a/single?' + qs({ client: 'gtx', sl: sl || 'auto', tl, dt: 't', q }), timeout: 14000 }); if (!Array.isArray(d) || !Array.isArray(d[0])) throw new HttpError('Unexpected translation response', 0); return { text: d[0].map(x => x?.[0] || '').join(''), det: d[2] }; };
      if (items.length === 1) { const r = await one(items[0]); return { out: [r.text], det: r.det }; }
      const split = async arr => { if (arr.length === 1) return [(await one(arr[0])).text]; const r = await one(arr.join('\n' + SEP + '\n')); const parts = r.text.split(SEP_RE).map(x => x.trim()); if (parts.length === arr.length && parts.every(Boolean)) return { parts, det: r.det }; const m = arr.length >> 1; return [...await split(arr.slice(0, m)), ...await split(arr.slice(m))]; };
      const r = await one(items.join('\n' + SEP + '\n')); const parts = r.text.split(SEP_RE).map(x => x.trim());
      if (parts.length === items.length && parts.every(Boolean)) return { out: parts, det: r.det };
      const m = items.length >> 1; const a = await split(items.slice(0, m)), b = await split(items.slice(m)); const flat = x => (Array.isArray(x) ? x : x.parts); return { out: [...flat(a), ...flat(b)], det: r.det };
    }
  },
  dict: {
    id: 'dict', name: 'Google (extension API)', timeout: 12000, batch: true,
    async run(items, sl, tl) {
      const url = 'https://clients5.google.com/translate_a/t?' + qs({ client: 'dict-chrome-ex', sl: sl || 'auto', tl, dt: 't' }) + items.map(q => '&q=' + encodeURIComponent(q)).join('');
      if (url.length > 7500) throw new HttpError('Too long for this service', 0);
      const d = await getJSON({ url, timeout: 12000 }); const arr = Array.isArray(d) ? d : d?.sentences ? [d] : null; if (!arr || arr.length !== items.length) throw new HttpError('Unexpected translation response', 0);
      return { out: arr.map(x => (Array.isArray(x) ? x[0] : typeof x === 'string' ? x : (x.sentences || []).map(s => s.trans).join(''))), det: Array.isArray(arr[0]) ? arr[0][1] : undefined };
    }
  },
  lingva: {
    id: 'lingva', name: 'Lingva', timeout: 12000, batch: false, max: 1800,
    async run(items, sl, tl) { const out = []; for (const q of items) { let ok = null, last; for (const h of ['lingva.thedreadful.eu', 'lingva.ml']) { try { const d = await getJSON({ url: `https://${h}/api/v1/${sl && sl !== 'auto' ? sl : 'auto'}/${tl}/${encodeURIComponent(q)}`, timeout: 11000 }); if (d?.translation) { ok = d.translation; break; } } catch (e) { last = e; } } if (ok == null) throw last || new HttpError('Lingva failed', 0); out.push(ok); } return { out }; }
  },
  mymemory: {
    id: 'mymemory', name: 'MyMemory', timeout: 12000, batch: false, max: 450,
    async run(items, sl, tl) { const out = []; for (const q of items) { const from = sl && sl !== 'auto' ? sl : guessSl(q); const d = await getJSON({ url: 'https://api.mymemory.translated.net/get?' + qs({ q, langpair: `${from}|${tl}` }), timeout: 11000 }); const t = d?.responseData?.translatedText; if (!t || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(t)) throw new HttpError('MyMemory limit reached', 429); out.push(t); } return { out }; }
  }
};
const ORDER = ['ms', 'gtx', 'dict', 'lingva', 'mymemory'];
const health = Object.fromEntries(ORDER.map(id => [id, { ok: 0, fail: 0, until: 0, ms: 0, last: '' }]));
const pickOrder = () => { const now = Date.now(); const live = ORDER.filter(id => health[id].until < now); const rest = ORDER.filter(id => health[id].until >= now).sort((a, b) => health[a].until - health[b].until); return [...live.sort((a, b) => score(b) - score(a)), ...rest]; };
const score = id => { const h = health[id]; return (h.ok + 1) / (h.ok + h.fail * 2 + 1) * 100 - (h.ms || 0) / 400 - ORDER.indexOf(id) * 3; };
const okMark = (id, ms) => { const h = health[id]; h.ok++; h.ms = h.ms ? h.ms * 0.6 + ms * 0.4 : ms; h.until = 0; h.last = ''; };
const failMark = (id, e) => { const h = health[id]; h.fail++; h.last = e.message; h.until = Date.now() + (e.status === 429 ? 60000 : e.status === 401 || e.status === 403 ? 45000 : e.status >= 500 ? 20000 : 8000); };
/** Translate one batch of strings with the healthiest provider; falls through to the next provider on any failure. */
async function runBatch(items, sl, tl, signal) {
  let last; const total = items.reduce((n, s) => n + s.length, 0);
  for (const id of pickOrder()) {
    if (signal?.aborted) throw Object.assign(new Error('Stopped'), { code: 'abort' });
    const p = P[id]; if (!p.batch && (items.some(s => s.length > p.max) || items.length > 6)) continue; if (id === 'dict' && total > 3500) continue;
    const t0 = Date.now();
    try { const r = await p.run(items, sl, tl); if (!r.out || r.out.length !== items.length || r.out.some((x, i) => items[i].trim() && !String(x ?? '').trim())) throw new HttpError('Empty or incomplete translation', 0); okMark(id, Date.now() - t0); return { out: r.out.map(String), det: r.det, provider: id }; }
    catch (e) { last = e; failMark(id, e); }
  }
  throw last || new HttpError('Translation failed', 0);
}
const cache = new Map();
/**
 * Translate an array of strings (quiz questions, options, explanations …). Same call as before; returns an array with .stats {total, done, kept}.
 */
export async function translateTexts(texts, tl, { sl = 'auto', onProgress = () => {}, signal } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Internet connection required. Already-translated languages still work offline.');
  const out = new Array(texts.length), ids = [];
  texts.forEach((x, i) => { const s = String(x ?? ''); if (s.trim() && !/^[\d\s.,:;%+\-–—()/]+$/.test(s)) { const hit = cache.get(`${sl}|${tl}|${s}`); if (hit != null) out[i] = hit; else ids.push(i); } else out[i] = x; });
  const LIMIT = 4800, chunks = []; let cur = [], n = 0;
  for (const i of ids) { const len = encLen(String(texts[i]).slice(0, 4500)) + 24; if (cur.length && (n + len > LIMIT || cur.length >= 60)) { chunks.push(cur); cur = []; n = 0; } cur.push(i); n += len; }
  if (cur.length) chunks.push(cur);
  const stats = { total: ids.length, done: 0, kept: 0, provider: '' }; onProgress(stats);
  async function run(g) {
    if (signal?.aborted) throw Object.assign(new Error('Stopped'), { code: 'abort' });
    try {
      const items = g.map(i => String(texts[i]).slice(0, 4500)); const r = await runBatch(items, sl, tl, signal); stats.provider = r.provider;
      g.forEach((i, j) => { const v = (r.out[j] || '').trim() || texts[i]; out[i] = v; cache.set(`${sl}|${tl}|${items[j]}`, v); }); if (cache.size > 4000) for (const k of [...cache.keys()].slice(0, 800)) cache.delete(k);
      stats.done += g.length; onProgress(stats);
    } catch (e) {
      if (e.code === 'abort') throw e;
      if (g.length > 1) { const m = Math.ceil(g.length / 2); await Promise.all([run(g.slice(0, m)), run(g.slice(m))]); }
      else { out[g[0]] = texts[g[0]]; stats.kept++; stats.done++; stats.lastError = e.message; onProgress(stats); if (stats.kept > Math.max(3, ids.length * 0.25)) throw e; }
    }
  }
  const conc = native() ? 4 : 3; let next = 0;
  await Promise.all(Array.from({ length: Math.min(conc, chunks.length) }, async () => { while (next < chunks.length) await run(chunks[next++]); }));
  out.stats = stats; return out;
}
/** Single text (used by the TXT/PDF tool): returns { text, det }. */
export async function gtRaw(q, sl, tl, signal) {
  const s = String(q); if (!s.trim()) return { text: s, det: undefined };
  const items = [s.slice(0, 4800)]; let last;
  for (let k = 0; k < 3; k++) { try { const r = await runBatch(items, sl || 'auto', tl, signal); return { text: r.out[0], det: r.det }; } catch (e) { last = e; if (signal?.aborted) throw new Error('STOPPED'); await sleep(500 * (k + 1)); } }
  throw last || new Error('Translation failed');
}
export const translateStats = () => ({ cache: cache.size, health: JSON.parse(JSON.stringify(health)) });
/** Self-test: tries every provider once ("Hello, how are you?" → tl) and reports which ones work on THIS device. */
export async function diagnose(tl = 'hi') {
  const res = [];
  for (const id of ORDER) { const t0 = Date.now(); try { const r = await P[id].run(['Hello, how are you?'], 'en', tl); const t = r.out?.[0]; if (!t || !t.trim()) throw new HttpError('Empty answer', 0); res.push({ id, name: P[id].name, ok: true, ms: Date.now() - t0, sample: t }); okMark(id, Date.now() - t0); } catch (e) { res.push({ id, name: P[id].name, ok: false, ms: Date.now() - t0, error: e.message + (e.status ? ` (HTTP ${e.status})` : '') }); failMark(id, e); } }
  return res;
}
