// Translator tab (v3.8): the TXT/PDF translator (any language → any language) inside the app + a one-tap "Test connection" that shows which translation services work on THIS device.
import { C, setC, esc, $, head, ui } from './core.js';
export function page(ctx) {
  setC(ctx);
  ui(head('TRANSLATOR', 'Translate TXT & PDF — any language', 'Pick a .txt or .pdf file (or a quiz exported as TXT), choose the languages and translate. Works on Windows and Android; several translation services are used automatically if one is busy.', '<button class="secondary" id="trTest">🩺 Test connection</button>') +
   '<div id="trDiag"></div><iframe id="trFrame" title="Translator" src="' + import.meta.env.BASE_URL + 'tools/txt-pdf-translator.html" style="width:100%;height:calc(100vh - 230px);min-height:520px;border:1px solid var(--line,#2d3558);border-radius:14px;background:#0b1020"></iframe>');
  $('#trTest').onclick = async () => {
    const box = $('#trDiag'); box.innerHTML = '<div class="u-glass"><span class="dots"><span></span><span></span><span></span></span> Testing every translation service on this device…</div>';
    const { diagnose } = await import('../translate.js'); const r = await diagnose('hi'); const ok = r.filter(x => x.ok).length;
    box.innerHTML = `<div class="u-glass"><b>${ok ? '✓ Translation works' : '✕ No translation service reachable'}</b> — ${ok} of ${r.length} services answered.${r.map(x => `<div class="rf-row"><div><b>${esc(x.name)}</b> <small class="u-sub">${x.ok ? x.ms + ' ms' : ''}</small><div class="u-sub">${x.ok ? esc(x.sample) : '<span class="red-text">' + esc(x.error) + '</span>'}</div></div><span>${x.ok ? '✅' : '❌'}</span></div>`).join('')}${ok ? '' : '<div class="u-sub">Check the internet connection, switch Wi-Fi/mobile data, or disable VPN/ad-blocking DNS, then test again.</div>'}</div>`;
  };
}
