# 3.6.0 — YouTube
- New tabs (Study Suite section): **YouTube Search** and **Shorts** (src/studio/yt.js).
- Free official YouTube Data API v3 with the user's own key (saved only on this device; tested on save). Videos play in YouTube's official embedded player.
- Search: query + length filter, search history chips (re-run / delete / clear), recently watched list, load more.
- Shorts: Study (GK, UPSC, current affairs, science, history, polity, geography, economy) and Fun (comedy, funny, stand-up, entertainment, animals, music); ≤120 s videos only; vertical player, ▲▼ buttons, arrow keys, auto-next.
- Quota saver: results cached 6 h; daily quota meter; clear messages for quota/invalid key/API not enabled.
- Electron: referrer header for YouTube embeds (file:// app).
