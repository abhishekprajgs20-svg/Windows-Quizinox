// Translate ONE quiz question (question + options + explanation) on demand, and remember it inside the quiz (quiz._live[code][questionId]).
// Used by the player's "🈯 This question" button and its "auto-translate as I go" mode. Several questions ahead can be prefetched quietly.
import { translateTexts } from './translate.js';
export const hasLive = (quiz, q, code) => !!quiz?._live?.[code]?.[q.id];
export function ensureLive(quiz, q, code) {
  if (hasLive(quiz, q, code)) return Promise.resolve(false);
  q._lp ||= {}; if (q._lp[code]) return q._lp[code];
  const opts = q.options.slice().sort((a, b) => a.original - b.original).map(o => o.text), texts = [q.text, ...opts, q.explanation || ''];
  const p = translateTexts(texts, code).then(r => {
    if (r.stats && r.stats.total && r.stats.kept >= r.stats.total) throw new Error(r.stats.lastError || 'Could not translate this question');
    (quiz._live ||= {}); (quiz._live[code] ||= {})[q.id] = { id: q.id, text: r[0] || q.text, options: r.slice(1, 1 + opts.length), explanation: r[1 + opts.length] || q.explanation || '' }; return true;
  }).finally(() => { delete q._lp[code]; }); q._lp[code] = p; return p;
}
