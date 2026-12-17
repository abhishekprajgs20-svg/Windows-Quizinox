// QUIZINOX Study Suite (v3.2): navigation constants. Pages are lazy-loaded from ./index.js.
export const STUDIO_NAV = [
  ['notes', '🗒', 'Notes'], ['vault', '🗄', 'Knowledge Vault'], ['teach', '🎓', 'QUIZINOX Teacher'],
  ['roadmap', '🧭', 'Exam Roadmap'], ['debate', '🗣', 'Discussion Room'], ['studio', '🛠', 'Content Studio'],
  ['translator', '🌐', 'Translator'], ['ytsearch', '▶', 'YouTube Search'], ['ytshorts', '📱', 'Shorts'], ['maps', '🌍', 'Map Practice · Earth'], ['mains', '✍', 'Mains Answer Writing'], ['refs', '📚', 'Quick Reference'], ['ocr', '📷', 'OCR · Photo to Text'],
];
export const STUDIO_TABS = STUDIO_NAV.map(x => x[0]);
export const STUDIO_LABELS = { notes: 'Notes — notebooks, sections & sub-sections', vault: 'Personal Knowledge Vault', teach: 'QUIZINOX Teacher · Teach Me', roadmap: 'Exam Countdown Roadmap', debate: 'Discussion Room · Debate with AI', studio: 'Content Creator Studio', translator: 'Translator · TXT & PDF, any language', ytsearch: 'YouTube Search · videos & history', ytshorts: 'YouTube Shorts · Study / Fun', maps: 'Map Practice · Earth (satellite) & outline maps', mains: 'Mains Answer Writing', refs: 'Quick Reference library', ocr: 'OCR · Photo to Text' };
