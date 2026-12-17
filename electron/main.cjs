const { app, BrowserWindow, session, shell, ipcMain, net } = require('electron');
const path = require('node:path');

app.setName('QUIZINOX');
app.setAppUserModelId('com.quizinox.desktop');

function uniqueDownloadPath(fileName) {
  const downloads = app.getPath('downloads');
  const ext = path.extname(fileName);
  const stem = path.basename(fileName, ext);
  let candidate = path.join(downloads, fileName);
  let n = 2;
  const fs = require('node:fs');
  while (fs.existsSync(candidate)) candidate = path.join(downloads, `${stem} (${n++})${ext}`);
  return candidate;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0a0f1b',
    title: 'QUIZINOX',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: false
    }
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    try { const h = new URL(url).hostname; if (h === 'puter.com' || h.endsWith('.puter.com')) return { action: 'allow' }; } catch { /* ignore */ }
    if (url.startsWith('https://') || url.startsWith('http://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  return win;
}

// Current Affairs: fetch RSS/article text from the main process (no browser CORS limits). http(s) only, text only, size-capped.
// v3.5: tries several client identities when a site answers 401/403/406/429, and never stops on a "client certificate needed" prompt.
const FETCH_IDS = [
  { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' },
  { 'User-Agent': 'Mozilla/5.0 (compatible; QUIZINOX-Reader/3.5; RSS reader)' },
  { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36' }
];
ipcMain.handle('quizinox:fetch-text', async (_e, url) => {
  try {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return { ok: false, error: 'Only http(s) addresses are allowed.' };
    let origin = ''; try { origin = new URL(url).origin + '/'; } catch { /* */ }
    let last = { ok: false, error: 'Could not fetch' };
    for (const id of FETCH_IDS) {
      try {
        const res = await net.fetch(url, { headers: { ...id, Accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, text/html;q=0.8, */*;q=0.5', 'Accept-Language': 'en-IN,en;q=0.9', 'Cache-Control': 'no-cache', Pragma: 'no-cache', Referer: origin }, cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(20000) });
        if (res.ok) { const text = await res.text(); return { ok: true, text: text.slice(0, 3000000) }; }
        last = { ok: false, status: res.status, error: `HTTP ${res.status}` };
        if (![401, 403, 406, 429, 451].includes(res.status)) break;
      } catch (e) { last = { ok: false, error: String((e && e.message) || e) }; if (/ERR_SSL_CLIENT_AUTH|CERT/i.test(last.error)) break; }
    }
    return last;
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});


// Translation / YouTube-free services: a narrow HTTP bridge (https only, text only, size-capped) so the app is not limited by browser CORS rules.
ipcMain.handle('quizinox:http', async (_e, o) => {
  try {
    if (!o || typeof o.url !== 'string' || !/^https:\/\//i.test(o.url)) return { error: 'Only https addresses are allowed.' };
    const method = o.method === 'POST' ? 'POST' : 'GET'; const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36', Accept: 'application/json, text/plain, */*', ...(o.headers && typeof o.headers === 'object' ? o.headers : {}) };
    const res = await net.fetch(o.url, { method, headers, body: method === 'POST' ? String(o.body ?? '') : undefined, cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(Math.min(30000, Math.max(3000, +o.timeout || 15000))) });
    const text = await res.text(); return { status: res.status, text: text.slice(0, 4000000) };
  } catch (e) { return { error: String((e && e.message) || e) }; }
});

// Some servers ask for a client certificate; the app has none — continue without one instead of showing a dialog.
app.on('select-client-certificate', (event, _wc, _url, _list, callback) => { event.preventDefault(); callback(); });

app.whenReady().then(() => {
  // Voice input and the OCR webcam button: allow microphone / camera (and nothing else) for the app window.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb, details) => cb(permission === 'media' && (!details || !details.mediaTypes || details.mediaTypes.every(t => t === 'audio' || t === 'video'))));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media');
  // Keep generated exports easy to find on Windows.
  session.defaultSession.on('will-download', (_event, item) => {
    item.setSavePath(uniqueDownloadPath(item.getFilename()));
  });
  // YouTube's embedded player needs to know the page's origin; the desktop app loads from a file, so give those requests a referrer.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/*', 'https://www.youtube-nocookie.com/*'] }, (details, cb) => { details.requestHeaders.Referer = 'https://quizinox.app/'; cb({ requestHeaders: details.requestHeaders }); });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
