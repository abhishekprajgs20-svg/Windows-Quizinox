// Listen mode (v3.7): reads quiz questions, explanations, current-affairs articles, notes, reference entries, mains questions and OCR text aloud
// with the device's own voices (works offline). One switch (🎧 in the top bar) turns the 🔊 buttons — and optional auto-reading — on or off.
const devaFrac = t => { const L = String(t || '').match(/\p{L}/gu) || []; return L.length ? L.filter(c => /[\u0900-\u097F]/.test(c)).length / L.length : 0; };
let ctx = null, obs = null, q = [], qi = 0, paused = false, curSrc = null, lastQ = '', pill = null, tick = 0;
const synth = () => window.speechSynthesis;
const cfg = () => { const s = ctx?.db?.settings; if (!s) return { on: false, rate: 1 }; return (s.listen ||= { on: false, rate: 1, voice: '', hiVoice: '', auto: false, autoExpl: false, opts: true }); };
const save = () => (ctx?.saveSettings || ctx?.save)?.();
export const supported = () => !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
/* ---------- speaking ---------- */
const clean = t => String(t || '').replace(/\[\[IMG:[^\]]*\]\]/g, ' ').replace(/https?:\/\/\S+/g, ' link ').replace(/[*#`_>|~]/g, ' ').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, ' ').replace(/\s+/g, ' ').trim();
const split = t => { const out = []; for (const s of clean(t).split(/(?<=[.!?।;:])\s+/)) { let x = s; while (x.length > 220) { let k = x.lastIndexOf(',', 220); if (k < 80) k = x.lastIndexOf(' ', 220); if (k < 40) k = 220; out.push(x.slice(0, k + 1)); x = x.slice(k + 1).trim(); } if (x) out.push(x); } return out; };
function pickVoice(hi) { const vs = synth().getVoices(); const c = cfg(); const name = hi ? c.hiVoice : c.voice; let v = name && vs.find(x => x.name === name); if (v) return v; const prefs = hi ? ['hi-IN', 'hi'] : ['en-IN', 'en-GB', 'en-US', 'en']; for (const p of prefs) { v = vs.find(x => x.lang === p) || vs.find(x => x.lang?.startsWith(p)); if (v) return v; } return null; }
function next() {
  if (qi >= q.length) { stop(false); return; } const text = q[qi++], hi = devaFrac(text) > 0.3; const u = new SpeechSynthesisUtterance(text); const v = pickVoice(hi); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = hi ? 'hi-IN' : 'en-IN'; u.rate = cfg().rate || 1;
  u.onend = () => { if (!paused) next(); }; u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') next(); }; synth().speak(u); showPill();
}
export function speak(text, src = null) { if (!supported()) return ctx?.toast?.('This device has no text-to-speech'); stop(false); q = split(text); if (!q.length) return; qi = 0; paused = false; curSrc = src; next(); }
export function stop(hide = true) { try { synth().cancel(); } catch { /* */ } q = []; qi = 0; paused = false; curSrc = null; if (pill) pill.classList.remove('on'); }
function togglePause() { if (!q.length) return; paused = !paused; if (paused) synth().cancel(); else { qi = Math.max(0, qi - 1); next(); } showPill(); }
function showPill() {
  if (!pill) { pill = document.createElement('div'); pill.id = 'lsPill'; pill.innerHTML = '<button data-a="p" title="Pause / resume">⏸</button><span>Listening…</span><button data-a="s" title="Slower">−</button><b></b><button data-a="f" title="Faster">+</button><button data-a="x" title="Stop">■</button>'; document.body.appendChild(pill); pill.onclick = e => { const a = e.target.closest('button')?.dataset.a; if (!a) return; const c = cfg(); if (a === 'p') togglePause(); else if (a === 'x') stop(); else { c.rate = Math.min(2, Math.max(0.5, +((c.rate || 1) + (a === 'f' ? 0.1 : -0.1)).toFixed(1))); save(); if (q.length && !paused) { qi = Math.max(0, qi - 1); synth().cancel(); next(); } } showPill(); }; }
  pill.classList.add('on'); pill.querySelector('[data-a=p]').textContent = paused ? '▶' : '⏸'; pill.querySelector('b').textContent = (cfg().rate || 1).toFixed(1) + '×';
}
/* ---------- reading specific things ---------- */
const textOf = el => { if (!el) return ''; if (/^(TEXTAREA|INPUT)$/.test(el.tagName)) return el.value; const c = el.cloneNode(true); c.querySelectorAll('button,.ls-btn,.ml-tag,script,style,[data-nolisten]').forEach(n => n.remove()); return c.innerText || c.textContent || ''; };
function questionText(h1) { const card = h1.closest('.player-card'); let t = textOf(h1); if (cfg().opts && card) { const opts = [...card.querySelectorAll('.answer-list .answer-text')].map((o, i) => `Option ${String.fromCharCode(65 + i)}. ${textOf(o)}`); if (opts.length) t += '. ' + opts.join('. '); } return t; }
function pageText() { const sel = String(window.getSelection?.() || '').trim(); if (sel.length > 3) return sel; const v = document.getElementById('view'); return v ? textOf(v) : ''; }
/* ---------- decorating the screen ---------- */
const TARGETS = ['.player-card h1', '.explanation-text', '.nw-body', '[data-listen]'];
function decorate() {
  const view = document.getElementById('view'); if (!view) return; if (curSrc && !curSrc.isConnected) stop();
  for (const el of view.querySelectorAll(TARGETS.join(','))) {
    if (el.dataset.ls) continue; el.dataset.ls = '1'; const b = document.createElement('button'); b.className = 'ls-btn'; b.type = 'button'; b.title = 'Listen'; b.textContent = '🔊'; b.dataset.nolisten = '1';
    b.onclick = e => { e.preventDefault(); e.stopPropagation(); if (curSrc === el && q.length) return stop(); speak(el.matches('.player-card h1') ? questionText(el) : (el.matches('.explanation-text') ? 'Explanation. ' + textOf(el) : textOf(el)), el); };
    el.insertAdjacentElement('beforebegin', b);
  }
  const c = cfg(), h1 = view.querySelector('.player-card h1');
  if (h1) { const key = h1.textContent; if (key !== lastQ) { lastQ = key; if (c.auto) speak(questionText(h1), h1); } } else lastQ = '';
  const fb = view.querySelector('.instant-feedback'); if (fb && !fb.dataset.lsDone) { fb.dataset.lsDone = '1'; if (c.autoExpl) speak(textOf(fb).replace(/Ask AI tutor|Save as difficult/g, ''), fb); }
}
const schedule = () => { if (tick) return; tick = setTimeout(() => { tick = 0; try { decorate(); } catch { /* */ } }, 160); };
function enable() { const view = document.getElementById('view'); if (!view || obs) return; obs = new MutationObserver(schedule); obs.observe(view, { childList: true, subtree: true }); decorate(); }
function disable() { obs?.disconnect(); obs = null; stop(); document.querySelectorAll('.ls-btn').forEach(b => b.remove()); document.querySelectorAll('[data-ls]').forEach(e => { delete e.dataset.ls; delete e.dataset.lsDone; }); }
function reflectBtn() { document.getElementById('listenBtn')?.classList.toggle('on', !!cfg().on); }
export function init(c) { ctx = c; if (cfg().on && supported()) enable(); reflectBtn(); }
export function set(on) { cfg().on = on; save(); on ? enable() : disable(); reflectBtn(); }
/** The 🎧 menu. */
export function menu(c) {
  ctx = c; const cf = cfg(); const vs = supported() ? synth().getVoices() : []; const en = vs.filter(v => /^en/i.test(v.lang)), hi = vs.filter(v => /^hi/i.test(v.lang));
  const sel = (id, list, cur) => `<select class="u-in" id="${id}"><option value="">Automatic</option>${list.map(v => `<option value="${v.name.replace(/"/g, '&quot;')}" ${v.name === cur ? 'selected' : ''}>${v.name} (${v.lang})</option>`).join('')}</select>`;
  const { el, close } = ctx.modal(`<div class="eyebrow">LISTEN MODE</div><h2>🎧 Read aloud</h2>${supported() ? '' : '<div class="notice compact">This device has no text-to-speech engine.</div>'}
   <label class="ls-row"><span><b>Listen mode</b><small>Shows 🔊 buttons on questions, explanations, articles, notes, reference entries and OCR text.</small></span><input type="checkbox" id="lsOn" ${cf.on ? 'checked' : ''}/></label>
   <label class="ls-row"><span><b>Auto-read each quiz question</b><small>Reads the question when it appears.</small></span><input type="checkbox" id="lsAuto" ${cf.auto ? 'checked' : ''}/></label>
   <label class="ls-row"><span><b>Also read the options</b></span><input type="checkbox" id="lsOpts" ${cf.opts !== false ? 'checked' : ''}/></label>
   <label class="ls-row"><span><b>Auto-read explanation after answering</b><small>Practice mode.</small></span><input type="checkbox" id="lsExpl" ${cf.autoExpl ? 'checked' : ''}/></label>
   <label class="ls-col">Speed <input type="range" id="lsRate" min="0.5" max="2" step="0.1" value="${cf.rate || 1}"/> <b id="lsRv">${(cf.rate || 1).toFixed(1)}×</b></label>
   <label class="ls-col">English voice ${sel('lsEn', en, cf.voice)}</label><label class="ls-col">Hindi voice ${sel('lsHi', hi, cf.hiVoice)}</label>${hi.length || !vs.length ? '' : '<div class="u-sub">No Hindi voice is installed on this device. Install one in your phone / Windows speech settings to hear Hindi text properly.</div>'}
   <div class="u-row" style="margin-top:12px"><button class="secondary" id="lsTest">▶ Test voice</button><button class="secondary" id="lsPage">🔊 Read this page</button><button class="u-acc" id="lsDone">Done</button></div>`);
  const $ = s => el.querySelector(s), commit = () => { cf.auto = $('#lsAuto').checked; cf.opts = $('#lsOpts').checked; cf.autoExpl = $('#lsExpl').checked; cf.rate = +$('#lsRate').value; cf.voice = $('#lsEn').value; cf.hiVoice = $('#lsHi').value; save(); };
  $('#lsRate').oninput = () => { $('#lsRv').textContent = (+$('#lsRate').value).toFixed(1) + '×'; };
  $('#lsOn').onchange = () => { commit(); set($('#lsOn').checked); }; $('#lsTest').onclick = () => { commit(); speak('This is how Quizinox will read to you. यह आवाज़ हिंदी के लिए है।'); };
  $('#lsPage').onclick = () => { commit(); close(); if (!cfg().on) set(true); setTimeout(() => speak(pageText()), 200); }; $('#lsDone').onclick = () => { commit(); close(); };
  if (supported() && !vs.length) synth().onvoiceschanged = () => { synth().onvoiceschanged = null; };
}
