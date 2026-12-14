// Finds the questions inside the text of a test paper / question PDF (no AI needed). Works for UPSC-style papers of coaching institutes:
// "Q1.", "Q.1", "Question 1", "1.", "1)" numbering, "(10 marks)", "150 words", directive words (Discuss, Examine, Critically analyse …).
const DIRECTIVE = /\b(discuss|examine|analy[sz]e|critically|evaluate|elucidate|comment|explain|describe|assess|highlight|illustrate|justify|substantiate|distinguish|compare|differentiate|elaborate|enumerate|suggest|bring out|throw light|account for|trace|outline|review|state|identify|clarify|write a note|short note|what|why|how|do you agree|is it|to what extent|in what way|mention|list|define|bring)\b/i;
const START = /^\s*(?:(?:Q(?:uestion|ues)?|प्रश्न)\s*\.?\s*(\d{1,3})\s*[.):\-–—]?|(\d{1,3})\s*[.):\-–—])\s*(.*)$/i;
const INSTR = /(time allowed|maximum marks|instructions?\b|candidates? (?:should|must)|answer (?:all|the following)|roll no|total marks|question paper|section\s*[-–]?\s*[a-d]\b)/i;
const WORDS_BY_MARKS = { 5: 75, 8: 120, 10: 150, 12: 200, 15: 250, 20: 300, 25: 400 };
const fix = s => String(s).replace(/(\w)-\s+(\w)/g, '$1$2').replace(/\s+/g, ' ').trim();
function meta(t) {
  let marks = 0, words = 0, m;
  if ((m = t.match(/(\d{1,2})\s*(?:marks?|mks?)\b/i)) || (m = t.match(/\[\s*(\d{1,2})\s*\]\s*$/)) || (m = t.match(/\(\s*(\d{1,2})\s*\)\s*$/))) marks = +m[1];
  if ((m = t.match(/(\d{2,3})\s*words?/i))) words = +m[1];
  let txt = t; for (let i = 0; i < 3; i++) txt = txt.replace(/[\(\[]\s*[^()\[\]]*?(?:marks?|words?)[^()\[\]]*[\)\]]\s*$/i, '').trim();
  for (let i = 0; i < 2; i++) txt = txt.replace(/\s*[-–|,&]?\s*\d{2,3}\s*words?\s*$/i, '').replace(/\s*[-–|,&]?\s*\d{1,2}\s*(?:marks?|mks?)\s*$/i, '').replace(/\s*[\[(]\s*\d{1,2}\s*[\])]\s*$/, '').trim();
  if (marks > 40) marks = 0; if (!words && marks) words = WORDS_BY_MARKS[marks] || marks * 15;
  return { text: txt, marks, words };
}
export function parseQuestions(raw) {
  let lines = String(raw || '').replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim());
  const freq = new Map(); lines.forEach(l => { if (l && l.length < 90) { const k = l.toLowerCase().replace(/\d+/g, '#'); freq.set(k, (freq.get(k) || 0) + 1); } });
  lines = lines.filter(l => { if (!l) return true; if (/^(?:page\s*)?\d{1,3}(?:\s*(?:\/|of)\s*\d{1,3})?$/i.test(l)) return false; const k = l.toLowerCase().replace(/\d+/g, '#'); return !(freq.get(k) >= 3 && l.length < 90 && !START.test(l)); });
  let cand = []; lines.forEach((l, i) => { const m = l.match(START); if (m) cand.push({ i, n: +(m[1] || m[2]), rest: m[3] || '', q: m[1] !== undefined }); });
  if (cand.filter(c => c.q).length >= 2) cand = cand.filter(c => c.q); // explicit "Q1." markers win over plain numbers (which are often sub-points)
  // choose the chain of numbers 1,2,3… (restarts allowed for new sections); other numbers are sub-points inside a question
  const chain = []; let last = 0; for (const c of cand) { if (c.n === last + 1 || (c.n === 1 && last >= 5) || (!chain.length && c.n <= 3)) { chain.push(c); last = c.n; } }
  let blocks = [];
  if (chain.length >= 2) { blocks = chain.map((c, k) => { const end = k + 1 < chain.length ? chain[k + 1].i : lines.length; return { no: c.n, raw: [c.rest, ...lines.slice(c.i + 1, end)].join(' ') }; }); }
  else { // no numbering: paragraphs that look like questions
    let cur = []; const paras = []; for (const l of [...lines, '']) { if (l) cur.push(l); else if (cur.length) { paras.push(cur.join(' ')); cur = []; } } blocks = paras.filter(p => p.length > 30 && (DIRECTIVE.test(p) || /\?\s*$/.test(p) || /marks?|words/i.test(p))).map((p, i) => ({ no: i + 1, raw: p }));
  }
  const out = [];
  for (const b of blocks) {
    const { text, marks, words } = meta(fix(b.raw)); if (text.length < 20) continue;
    const warn = INSTR.test(text) && !DIRECTIVE.test(text) ? 'looks like instructions' : (!DIRECTIVE.test(text) && !/\?\s*$/.test(text) && text.length < 45 ? 'may not be a question' : '');
    out.push({ no: b.no, text, marks, words, warn });
  }
  return out;
}
