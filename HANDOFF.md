# HANDOFF — Gram-Arogya-Connect

> Project root = the folder containing `package.json` (zip folder `Gram-Arogya-Connect-v1.5.5/`; package.json says 1.5.8, index.html badge says v1.5.6).
> Stack: Node 22 + Express + Mongoose + socket.io. Frontend = vanilla JS SPA, **no bundler** (do not add React/Vite/build steps; vendor any library under `public/vendor/` and add it to the service-worker cache).

## NEXT STEP
**Session 3 — Icons + broken assets cleanup.** Start with: browser console/network 404 audit (logo, `sunita-tai.webp`, manifest icon is a `.webp` declared 512x512 `any maskable` — check it), then replace text glyphs/emoji used as icons (e.g. `?`-style glyphs in `.support-icon`, `.location-button`, `.sidebar__profile` chevron, `->` arrows, quick-action tiles, toast icons) with one inline-SVG sprite + `icon(name)` helper. The S2 menu already uses inline `currentColor` SVGs (copy that style, 24px viewBox, stroke 1.8). Do not touch auth/ASHA/QR logic.

## SESSION PLAN
- [x] S0 Recon (done lean, folded into S1: no separate S0 run happened; git repo created, this file written)
- [x] S1 Theme system (CSS variables, light/dark, persistence)
- [x] S2 Profile menu + logout
- [ ] S3 Icons + broken assets cleanup
- [ ] S4 ASHA signup with unique ID
- [ ] S5 Demo account seeding (backend only, 9810626865)
- [ ] S6 Vitals dashboard with charts (frontend)
- [ ] S7 QR end-to-end + shared record page
- [ ] S8 Triage overhaul part A (flow + inputs)
- [ ] S9 Triage overhaul part B (result screen + polish)
- [ ] S10 Final QA, service worker cache bump, README/Render env notes

## RUN LOCALLY
```
npm install
cp .env.example .env   # (no .env.example exists; create .env by hand)
npm start              # node src/server.js, default PORT 4000
npm test               # node tests/controller-smoke.js (needs mongoose installed)
```
Env vars (src/**): `MONGODB_URI` (default `mongodb://127.0.0.1:27017/gram_arogya_connect_v15`), `ENCRYPTION_KEY` (64-char hex; if missing a random in-memory key is used and encrypted data is lost on restart), `PORT` (default 4000), `NODE_ENV` (`production` → static maxAge 1h), `CLIENT_ORIGIN` (CORS, default `*`), `PUBLIC_BASE_URL`, `RATE_LIMIT_PER_MINUTE`, `SOS_RATE_LIMIT_PER_MINUTE`, `RECORD_SHARE_DAYS`, `SSL_KEY_PATH` + `SSL_CERT_PATH` (optional HTTPS). I did not verify which of the less common ones are mandatory.

## FILE MAP
Backend: `src/server.js` (app + socket.io), `src/routes/api.js` (all routes under `/api/v1`: auth register/login/me/logout/location, facilities/nearby, profile (+batch, +share), shared-record/:token, queue, appointments, asha/patients, sync/asha, sos, health), `src/controllers/*` (userAuthController = login/register/session, authController = profile, recordShareController = QR share tokens, ashaController, queueController, sosController, syncController, facilityController), `src/models/{User,Profile,RecordShare,Appointment,AshaSyncRecord,SosDispatch}.js`, `src/utils/{encryption,idGuard,offlineQueue,qrSvg}.js` (QR SVG is server-generated: white rect + `#063f38` modules), `src/vendor/QRCode/*`, `src/validators/*`, `src/middleware/{security,errorHandler}.js`, `src/config/{db,https}.js`.

Frontend (`public/`): `index.html` (SPA shell; profile menu markup `#profile-menu-root` ~L150 (a direct child of `<body>`, before `#auth-screen`); views are `<section class="page" data-view="home|triage|teleconsult|appointments|medicines|records|worker">`; `#auth-screen` ~L150; modals `#location-modal #profile-modal #sos-modal #assistant-drawer` ~L157-160), `doctor.html` + `js/doctor.js` (public shared-record page; own inline `<style>`), `js/app.js` (~83 KB), `css/style.css` (~70 KB), `sw.js`, `manifest.webmanifest`.

### js/app.js (line numbers as of end of S2; the S1 numbers below this heading are stale by +8 before L420 and +~150 after it, grep by function name)
- **S2 block: L426-L580** `openProfileMenu / closeProfileMenu / fillProfileMenu / syncProfileMenuChecks / positionProfileMenu / bindProfileMenu / logout / clearClientSession / retryPendingLogout`; `initAccount` ~L1108 now also shows the post-logout message and retries a pending logout.
- 1-4 `$`/`$$` helpers; 6-45 **GACTheme** (S1); 47+ `defaultProfile`, `state`
- 252 `init` (calls `bindProfileMenu()` after `bindActions()`), 280 `runLoader`, 298-362 navigation/sidebar/hash routing, 363-421 `bindActions`/modals/overlays
- Triage: 422 `renderSymptoms`, 435 `assessSymptoms` (renders into `#triage-result`) — keep existing triage logic intact
- Appointments/queue: 460-531; Teleconsult: 532-638; Medicines: 639
- Profile + QR: 661 `populateProfileForm`, 670 `saveProfile`, 693 `ensureDoctorShareQr`, 726 `updateProfileUI`
- SOS 737; offline sync 774; assistant chat 801-849
- Language: 850 `captureStaticText`, 865 `translate`, 872 `applyLanguage` (en/hi/mr; `localStorage gac-language`; `#language-select`)
- 892 connection state, 900 toast, 909-920 helpers
- Auth/account: 925 `currentUser`, 931 `applyRoleUI`, 936 ASHA patient list, 946 `initAccount` (login is always required on load), 955 `bindAccountUI`, 961-982 `showAuth/hideAuth/submitAuth`, 983 server profile, 984-989 location/PHC picker
- Last line registers `/sw.js`

### css/style.css (line numbers as of end of S1; S2 appended **L692-L720** `.pm-*` / `.profile-menu` rules at the very end)
1 `:root` (+ theme tokens) · 50 loader · 69 brand · 79 shell · 121 common · 141 home · 172 inner pages · 180 teleconsult · 184 appointments · 188 medicines · 191 records · 194 worker · 197 modals/assistant/toast/SOS · 205 responsive · 227 v1.2 refined UI (**2nd `:root` at 228, overrides the 1st**) · **249 `:root[data-theme="dark"]` block** · 310 full-hit-area buttons · 333 loading state · 353 floating sidebar · 451 compact rail · 488 content surfaces · 584 floating system elements · 643 auth + location + hit-area (`.auth-card`, `.location-button`) · 653 v1.5.5 nav · 670 logo · 679 ABHA-card QR.
Topbar/profile area: `.topbar`/`.topbar__actions` ≈ L104 & L444; sidebar profile `.sidebar__profile`; auth UI L647.

## DECISIONS
### S1 — Theme system
- **Mechanism:** `<html data-theme="light|dark">` (resolved) and `data-theme-mode="light|dark|system"` (chosen). Inline boot script in `<head>` of `index.html` and `doctor.html` sets both before first paint from `localStorage["gac_theme"]` (default `system` via `prefers-color-scheme`), listens for OS changes while mode is `system`, and exposes `window.__gacApplyTheme`.
- **API (app.js):** `window.GACTheme = { set(mode), get(), onChange(cb), resolved() }`. `set('light'|'dark'|'system')` persists + applies. `get()` returns the stored **mode**; `resolved()` returns the **actual theme** (`'light'|'dark'`). `onChange(cb)` → `cb({mode, theme})`, returns an unsubscribe fn; fires on set(), OS change, and cross-tab `storage` events. `<meta name="theme-color">` is synced automatically (dark = `#0c1513`).
- **Tokens (all in `:root`; dark overrides in `:root[data-theme="dark"]`, style.css ≈L249). Always use these, never new hex literals:**
  - Surfaces: `--canvas` (page bg), `--surface` (solid card bg, was `#fff`), `--surface-2` / `--surface-3` / `--surface-4` (progressively stronger tints for subtle fills / hover / selected), `--paper` (translucent card, pre-existing), `--mint`, `--blue`, `--amber`, `--lavender`, `--red-soft` (category tints)
  - Text: `--ink`, `--ink-soft`, `--muted`, `--muted-2`; accent text `--green-ink`, `--green-ink-strong`, `--red-ink`, `--amber-ink`, `--blue-ink`, `--lav-ink`
  - Lines: `--line`, `--line-strong`, `--line-accent`; translucent helper triplets used as `rgb(var(--edge) / .1)`, `rgb(var(--glass-rgb) / .7)`, `rgb(var(--glass-tint-rgb) / .8)`
  - Brand (unchanged semantics, tuned for dark): `--green` (button bg, white text on it), `--green-2`, `--green-dark`, `--red`; shadows `--shadow-sm/md/lg`
  - Rules: text on brand-green/red buttons stays literal `#fff`; use `--green-ink`/`--red-ink` (not `--green`/`--red`) for green/red **text**; the ABHA QR frame must stay `#fff` (scannability); dark green hero/brand gradients are intentionally the same in both themes.
- **For charts (S6):** read colours at draw time with `getComputedStyle(document.documentElement).getPropertyValue('--green-ink')` etc. and redraw in a `GACTheme.onChange` callback.
- Light mode was verified visually unchanged vs the original (pixel diff ≤ ~1.3% subtle per view; location modal differed only by animation timing).
- Because the converter bucketed near-identical tints into shared tokens, a few light-mode tints moved by 1-3 RGB steps (imperceptible).
- Service worker: untouched in S1 (it is network-first, so new CSS/JS load online); cache-name bump is deferred to S10.
- Dev tooling used for S1 testing is **not in the repo** (throw-away Playwright harness with a stubbed API), so no new dependencies.

### S2 — Profile menu + logout
- **Triggers:** `.sidebar__profile` and `.avatar-button` now use `data-action="profile-menu"` (+ `aria-haspopup="menu"`, `aria-expanded`, `aria-controls="profile-menu"`). `data-action="profile"` is no longer used by any element (the `bindActions` listener for it is kept, harmless). The old profile **modal** is opened by the menu's "View profile" item (`openModal('profile')`).
- **Menu:** `#profile-menu-root` (fixed full-screen wrapper, z-index 120, contains `.pm-backdrop` + `#profile-menu`). Items: View profile, Appearance (Light/Dark/System via `GACTheme.set`, `aria-checked` synced through `GACTheme.onChange`), Language (English/हिन्दी/मराठी buttons call the existing `applyLanguage`; `applyLanguage` calls `syncProfileMenuChecks()`; the topbar `#language-select` stays in sync), Log out. Header shows `[data-user-name]`, `currentUser.loginId` and a role badge (Patient / ASHA worker; **S4 can add `ashaId` under `#pm-login`**).
- **Behaviour:** desktop = popover positioned from the trigger rect (sidebar trigger opens upward, topbar avatar opens downward, right-aligned, clamped to viewport); <=620px = bottom sheet with dimmed backdrop (CSS), inline position styles are cleared. Closes on backdrop click, Escape (focus returns to trigger), Tab, hashchange; Arrow/Home/End roving focus. Menu stays open after theme/language change so the effect is visible.
- **Logout (`logout()`):** `POST /api/v1/auth/logout` (6 s timeout; success = 2xx or 401) -> `clearClientSession()` (disconnect `state.socket`, stop call timer + media tracks, close overlays, remove `gac-profile:*` and `gac-doses` from localStorage, null `currentUser`, reset `state.profile`, clear QR box + ASHA list, `showAuth()`) -> `location.replace('/')` (full reload: drops all memory state and the `#hash`, always lands on login). Theme (`gac_theme`), language, sidebar state and the "remember me" login hint are intentionally kept. A flag in `sessionStorage` (`gac-logged-out`) makes the login screen say "You have been logged out." (or the offline variant).
- **Offline/failed logout:** local logout still happens; `localStorage['gac-logout-retry']='1'` and the server call is retried on next load and on the `online` event (`retryPendingLogout`). Login screen tells the user honestly that the server session ends when back online. (The session cookie is HttpOnly, so it can't be cleared client-side.)
- **Back button / caching:** `server.js` now sets `Cache-Control: no-store` on every `/api` response; the SW already bypasses `/api/*` (unchanged). `pageshow` with `event.persisted` (bfcache restore) re-checks `/auth/me` and reloads if the session is gone. Static HTML/JS/CSS contain no user data (login is enforced client-side on every load), so SW-cached shell files are safe.
- **i18n:** added hi/mr phrases for the new labels to `phraseBook`; `#profile-menu-root` was added to `captureStaticText` roots.
- **Tested (Playwright + stub API, not in repo):** open/close (click, Esc, Tab, outside, backdrop), arrow-key navigation, theme switch + persistence across reload, language switch, view-profile modal, logout (API called once, socket disconnected, localStorage cleaned, hash cleared, login screen + message, API 401 afterwards), Back button after logout, offline-logout retry, 360px bottom sheet in light + dark with no horizontal scroll. No page errors.

## KNOWN BUGS / RISKS
- Version drift: package.json 1.5.8 vs index.html badge `v1.5.6`, asset query strings `?v=1.5.6`, SW cache `gram-arogya-v1.5.8-qr-render2`.
- `sw.js` ASSETS list does not include anything under `public/vendor/` yet (needed once S6 vendors a chart library) and `/api/*` is bypassed; fallback for failed navigations is `/index.html`.
- Two `<meta name="theme-color">` tags in index.html (`#0b6b5d` and `#087968`) — pre-existing duplication.
- `style.css` has two `:root` blocks (L1 and L228) defining overlapping variables (`--line`, `--paper`, `--green`, `--canvas`…); the later one wins. Don't add duplicates; put dark values only in the dark block.
- Many rules in style.css are minified single-line blocks at the end of the file (L643+), so grep before editing.
- Pre-existing **light-mode** contrast issues (≈10-20 small/muted text spots per view by an automated check, mostly 11px muted labels); not caused by S1, worth a pass in S10.
- `npm test` / `npm start` need `npm install` (no `node_modules` in the uploaded zip) and a reachable MongoDB.
- S1 could only be tested against a stubbed API (no Mongo here): real login → triage → records flows with live data were not exercised.
- ASHA patient list rows show "PHC not selected" when the API returns no `selectedPhc` (seen with stub data; check against real data).
- (S2) `init()` calls `fetchQueue()` before login, so every page load logs one `401` in the console until the user logs in (pre-existing, harmless; could be moved after login in a later session).
- (S2) Sessions are single-token per user (`User.sessionTokenHash`): logging in on a second device invalidates the first. Logout therefore ends the session everywhere. Pre-existing design.
- (S2) No global 401 handler: if a session expires mid-use, individual views show their own errors instead of returning to login. Candidate for S10.
- (S2) Real-socket disconnect was verified with a fake `io`; the real socket.io client was not available offline here.
- (S2) `npm start`/`npm test` still not run in this environment (no node_modules/MongoDB); `node --check` passes on `public/js/app.js` and `src/server.js`.
