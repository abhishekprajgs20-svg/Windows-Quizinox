# 3.5.0 — Current Affairs repair
- Fetch: layered fallback (direct with several identities -> RSS-to-JSON / AllOrigins / CorsProxy / CodeTabs relays), remembered per site. Feeds are validated, so a blocked HTML page is never taken for news. Electron ignores client-certificate prompts (ERR_SSL_CLIENT_AUTH_CERT_NEEDED). Clear messages for 401/402/403/404/429/5xx.
- Error banners (yellow) appear the moment a source fails, each has a ✕, plus "Hide all" — in both CURRENT AFFAIRS and CURRENT AFFAIRS HUB.
- New English defaults added once (existing sources untouched): International Relations, BBC World, BBC India, The Hindu International, Indian Express UPSC Essentials, PIB Press Releases (English), The Hindu National. All sources are English-only by default; Hindi items are hidden.
- Full articles: shared extractor (src/upsc/article.js) returns whole text AND inline images/captions, exact publish time (PIB "Posted On"), and is pre-downloaded in the background for new items.
- Images: no-referrer + automatic retry through an image relay; broken images disappear cleanly.
- Every article (both screens) shows Source · date/time · "x ago".
- CURRENT AFFAIRS HUB: redesigned with thumbnails, source filter chips, in-place full reader with images; subject/GS/date/AI tools kept. Sources dialog is now the same as in CURRENT AFFAIRS.
