// Search everything (Ctrl+K · 🔎) — v3.7. A fast, offline "jump to anything" box that searches the app's tabs, quizzes, notes, current-affairs articles,
// reference library, flashcards, mains questions and your map places. It is separate from (and does not change) the Question search tab.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let box = null, idx = null, ctx = null, sel = 0, res = [], t = 0;
const norm = s => String(s || '').toLowerCase();
function build() {
  const db = ctx.db, I = []; const add = (type, icon, title, sub, text, go) => I.push({ type, icon, title: String(title || '').slice(0, 140), sub: String(sub || '').slice(0, 90), k: norm(title + ' ' + (text || '')).slice(0, 1200), go });
  document.querySelectorAll('[data-tab]').forEach(b => { const tab = b.dataset.tab, l = (b.textContent || '').replace(/\s+/g, ' ').trim(); if (l && tab && !I.some(x => x.type === 'Go to' && x.go.tab === tab)) add('Go to', '↗', l, 'Open this section', '', { tab }); });
  for (const q of db.quizzes || []) add('Quiz', '▶', q.title, `${q.questions?.length || 0} questions · ${q.subject || ''}`, q.subject + ' ' + (q.description || ''), { tab: 'quizzes' });
  for (const n of db.studio?.notes?.items || []) add('Note', '🗒', n.title, 'Notes', n.body, { tab: 'notes' });
  for (const a of (db.upsc?.ca?.articles || []).slice(0, 2500)) add('Article', '📰', a.headline, `${a.source || ''}${a.date ? ' · ' + new Date(a.date).toLocaleDateString() : ''}`, a.summary, { art: a.id });
  for (const c of db.upsc?.flash?.cards || []) add('Flashcard', '🃏', c.front, 'Flashcards', c.back, { tab: 'flash' });
  for (const q of db.studio?.mains?.qs || []) add('Mains Q', '✍', q.text, `${q.marks || ''} marks · ${q.subject || ''}`, '', { tab: 'mains', q: q.id });
  for (const e of db.studio?.refs?.mine || []) add('Reference', '📚', e.title, e.subject, e.body, { tab: 'refs', ref: e.id });
  for (const p of db.studio?.map?.pins || []) add('Map place', '📍', p.name, p.group || 'My places', p.note, { tab: 'maps' });
  idx = I;
}
const REF_BUILTIN = async () => { try { const m = await import('./studio/refdata.js'); return m.REFS; } catch { return []; } };
function search(q) {
  const toks = norm(q).split(/\s+/).filter(Boolean); if (!toks.length) return idx.filter(x => x.type === 'Go to').slice(0, 12);
  const out = []; for (const it of idx) { const ti = norm(it.title); let s = 0, ok = true; for (const w of toks) { const num = /^\d+$/.test(w), re = num ? new RegExp(`(^|\\D)${w}(?!\\d)`) : null; const a = num ? (re.test(ti) ? ti.search(re) : -1) : ti.indexOf(w); if (a >= 0) s += a === 0 ? 6 : 4; else if (num ? re.test(it.k) : it.k.includes(w)) s += 1; else { ok = false; break; } } if (ok) out.push([s + (it.type === 'Go to' ? 2 : 0), it]); if (out.length > 400) break; }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 40).map(x => x[1]);
}
function render() {
  const list = box.querySelector('.pal-list'); list.innerHTML = res.length ? res.map((r, i) => `<button class="pal-it ${i === sel ? 'on' : ''}" data-i="${i}"><span class="pal-ic">${r.icon}</span><span class="pal-tx"><b>${esc(r.title)}</b><small>${esc(r.type)}${r.sub ? ' · ' + esc(r.sub) : ''}</small></span></button>`).join('') : '<div class="pal-none">Nothing found. Try fewer words.</div>';
  list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}
async function go(r) {
  close(); const g = r.go; if (g.art) { const m = await import('./studio/pib.js'); return m.openArticle?.(g.art, ctx); }
  if (g.ref) window.__refOpen = g.ref; if (g.q) window.__mainsOpen = g.q; ctx.setTab(g.tab);
}
function close() { box?.remove(); box = null; document.removeEventListener('keydown', onKey, true); }
function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(res.length - 1, sel + 1); render(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); } else if (e.key === 'Enter' && res[sel]) { e.preventDefault(); go(res[sel]); }
}
export async function open(c) {
  if (box) return close(); ctx = c; sel = 0; build();
  if (!idx.some(x => x.type === 'Reference' && x.builtin)) { const R = await REF_BUILTIN(); for (const e of R) idx.push({ type: 'Reference', icon: '📚', title: e.t, sub: e.s, k: norm(e.t + ' ' + e.d + ' ' + (e.k || '')).slice(0, 900), builtin: 1, go: { tab: 'refs', ref: 'b:' + e.t } }); }
  box = document.createElement('div'); box.className = 'pal-back'; box.innerHTML = '<div class="pal"><input class="pal-in" placeholder="Search notes, articles, references, flashcards, mains questions, quizzes… (Esc to close)" autocomplete="off" spellcheck="false"/><div class="pal-list"></div><div class="pal-foot">↑↓ choose · Enter open · Esc close · for searching inside quiz questions use <b>Question search</b></div></div>';
  document.body.appendChild(box); const inp = box.querySelector('.pal-in'); res = search(''); render(); inp.focus();
  inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { res = search(inp.value); sel = 0; render(); }, 70); };
  box.onclick = e => { if (e.target === box) return close(); const b = e.target.closest('.pal-it'); if (b) go(res[+b.dataset.i]); }; document.addEventListener('keydown', onKey, true);
}
