# HANDOFF — Gram-Arogya-Connect

> Project root = the folder containing `package.json` (zip folder `Gram-Arogya-Connect-v1.5.5/`; package.json says 1.5.8, index.html badge says v1.5.6).
> Stack: Node 22 + Express + Mongoose + socket.io. Frontend = vanilla JS SPA, **no bundler** (do not add React/Vite/build steps; vendor any library under `public/vendor/` and add it to the service-worker cache).

## NEXT STEP
**Session 4 — ASHA signup with unique ID.** Backend: `src/controllers/userAuthController.js` (register already accepts a role `asha`), `src/models/User.js`, `src/validators/*`; frontend: the auth card in `index.html` (`#auth-screen`, role picker `#auth-role-field`) and `submitAuth`/`bindAccountUI` in `app.js`. The S2 profile menu header (`#pm-login`) is where an `ashaId` can be shown. For any new UI icon use `icon('name')` (see **S3 — Icons** below); if the icon you need is not in the sprite, add it to the sprite first (instructions there). Do not touch auth/QR logic beyond what S4 needs.

## SESSION PLAN
- [x] S0 Recon (done lean, folded into S1: no separate S0 run happened; git repo created, this file written)
- [x] S1 Theme system (CSS variables, light/dark, persistence)
- [x] S2 Profile menu + logout
- [x] S3 Icons + broken assets cleanup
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

Frontend (`public/`): `index.html` (SPA shell; profile menu markup `#profile-menu-root` ~L150 (a direct child of `<body>`, before `#auth-screen`); views are `<section class="page" data-view="home|triage|teleconsult|appointments|medicines|records|worker">`; `#auth-screen` ~L150; modals `#location-modal #profile-modal #sos-modal #assistant-drawer` ~L157-160), `doctor.html` + `js/doctor.js` (public shared-record page; own inline `<style>`), `js/app.js` (~83 KB), `css/style.css` (~70 KB), `sw.js`, `manifest.webmanifest`. **S3 additions:** inline icon sprite `<svg id="gac-icons">` right after `<body>` in `index.html`; `icon()` / `setIcon()` / `imageFallback()` at the top of `app.js` (grep by name); S3 CSS blocks appended at the end of `style.css` (`/* S3 ... */` comments, `.icon` base rule first); generated PNG icons + `favicon.ico` (`public/images/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `public/favicon.ico`).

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

### S3 — Icons + broken assets
- **Audit result (browser, stub API):** no 404s for any declared asset (logo, `sunita-tai.webp`, `manifest.webmanifest`, css/js). Only console noise was the known pre-login `401`s. Real problems found: (1) manifest icon was `sunita-tai.webp` (480x480 WebP *declared* 512x512, `any maskable`, a portrait not the app logo) -> not installable-quality; (2) no favicon / apple-touch-icon at all (`/favicon.ico` would 404); (3) every text glyph used as an icon (`?`, `→`, `✓`, `⌖`, `⋯`, `×`, `♨ ◌ ◉ ◇ ≈ ↘ ≋ ♡ ○`, `✚ □ ◒ ≡`, `☏ ♩ ▣ ⌁ ⌾`, `↻`) which renders with whatever font the OS has; (4) close `×` buttons had no accessible name; (5) the doctor placeholder avatar was overwritten with the patient's initials by `updateProfileUI` (`$$('.avatar')`) — now `.avatar:not(.avatar--doctor)`.
- **Sprite = inline in `index.html`** (not `public/vendor/icons.svg`): no extra request, no flash of empty icons, works offline with zero SW changes. Source: **Lucide** (`lucide-static` 1.66.0, ISC licence — licence note is in the HTML comment above the sprite). Each icon is a `<symbol id="i-NAME" viewBox="0 0 24 24">`; stroke/fill come from the `.icon` CSS class (`stroke: currentColor; fill: none; stroke-width: 1.8; round caps/joins`), so icons follow the theme automatically (light/dark verified).
- **Helper API (app.js, global functions):**
  - `icon(name, opts?)` -> HTML string `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-NAME"></use></svg>`. `opts.label` -> exposes it (`role="img"` + `aria-label`); `opts.class` adds a class. Logs `console.warn('[icon] unknown icon name: …')` for a name that is not in the sprite.
  - `setIcon(svgOrParent, name)` -> swaps the icon of an existing `<svg class="icon">` (used for mic/camera on-off).
  - Static markup (no JS): `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-NAME"></use></svg>`.
  - `showToast(title, message, glyph)` -> 3rd arg is now an icon **name** (default `'check'`); the legacy `'!'` and `'✓'` still work (mapped to `triangle-alert` / `check`).
  - Icons are decorative by default. Icon-only buttons need an `aria-label` on the button (close buttons now have `aria-label="Close"`; note static `aria-label`s are English-only, `captureStaticText` only translates text nodes).
- **Sizing:** `.icon` is `1.25em` by default; each context has its own rule in the S3 CSS blocks (e.g. `.quick-card__icon .icon` 22px, `.btn .icon` 18px, `.check-state .icon` 12px). When you place an icon in a new container, add a size rule rather than relying on font-size.
- **Available icon names (37):** `arrow-right`, `baby`, `battery-low`, `brain`, `calendar-check`, `calendar-clock`, `check`, `chevron-right`, `circle-help`, `ellipsis`, `file-text`, `heart-pulse`, `hospital`, `image-off`, `locate-fixed`, `lock`, `map-pin`, `mic`, `mic-off`, `orbit`, `phone`, `phone-off`, `pill`, `refresh-cw`, `send`, `shield-check`, `stethoscope`, `thermometer`, `triangle-alert`, `user-round`, `video`, `video-off`, `waves`, `wifi`, `wind`, `x`, `zap`.
- **Adding an icon:** `npm pack lucide-static` (or open https://lucide.dev), take `icons/NAME.svg`, copy its *inner* elements (paths/circles/…, not the `<svg>` wrapper) into a new `<symbol id="i-NAME" viewBox="0 0 24 24">…</symbol>` inside `#gac-icons` in `index.html` (keep alphabetical order), then `icon('NAME')`. No build step.
- **Where icons were replaced (one commit per view):** shell (sidebar help card/arrow/profile row, topbar location pin), home (hero buttons, quick actions), triage (symptom tiles, result badge, privacy note, doctor panel), teleconsultation (call controls incl. mic/camera state swap, mode switch, device checks, encrypted badge, schedule card), appointments (confirm button), medicines (pill badge, taken check), ASHA workspace (patient row arrow; the legacy `#sync-icon` states), overlays (close buttons, SOS sent, chat send, toast, detect-location). Symptom icon map is `symptoms[]` in app.js (judgement calls: stomach pain = `zap`, breathlessness = `waves`, dizziness = `orbit`, because Lucide has no stomach/lungs icon — change the name there to taste).
- **Not replaced on purpose:** the main nav / mobile-nav / sidebar-toggle / S2 profile-menu SVGs (already inline `currentColor` SVGs, not broken; could be migrated to the sprite later), the `Rx` badge and `SOS` / `QR` text badges (text, not glyph icons), `·` / `—` / `…` punctuation, the `.status-dot` / `<i>` CSS dots.
- **i18n side effects:** phrase-book keys changed because the glyph left the text node: `'⌾ Encrypted'` -> `'Encrypted'`, `'✓ Taken'` -> `'Taken'` (the medicine button now renders `icon('check') + ' ' + translate('Taken')`). Verified hi/mr still translate. If you add a static label next to an icon, key the phrase-book on the text *without* the glyph.
- **Manifest/app icons:** generated from the existing logo (centre-cropped to the same circle the UI shows, 312px source upscaled — slightly soft at 512; replace with a vector/high-res original if you have one): `icon-192.png`, `icon-512.png` (purpose `any`), `icon-maskable-512.png` (brand green `#087968` full-bleed, logo inside the 80% safe zone), `apple-touch-icon.png` (180, opaque), `favicon.ico` (16/32/48). `manifest.webmanifest` now lists these (the `sunita-tai.webp` entry is gone); `index.html` and `doctor.html` link favicon + apple-touch-icon; `sw.js` `ASSETS` precaches them (cache name **not** bumped — still deferred to S10; SW is network-first and `addAll` happens on the SW file change anyway).
- **Image hygiene:** every `<img>` now has `width`/`height` (logos match their CSS size, hero logo uses the native 363x312 so `height:auto` reserves the right space, Sunita 480x480); below-the-fold / hidden Sunita avatars are `loading="lazy" decoding="async"`; decorative images keep `alt=""` (+`aria-hidden` where they sit next to text), meaningful ones keep descriptive `alt`. Measured layout shift on both pages: CLS 0.
- **Image fallback:** `imageFallback(img)` (app.js) swaps a failed `<img>` for a `<span class="… img-fallback">` with an icon (`hospital` for logos, `user-round` for Sunita), same classes/size, `aria-label` = original alt. Triggered by a capturing `error` listener on `document` plus a scan of already-failed images at `init()`. Tested by blocking both image files: 6/6 images replaced, no page errors, layout intact. (`doctor.html` has no JS fallback — it only has one logo.)
- **Tested (Playwright + stub API, harness not in repo):** all 7 views x light/dark x desktop(1280)/mobile(390) screenshots with no page errors; toast variants, urgent/normal triage badge, dose toggle, mic/camera icon swap + reset on end, Hindi labels; every `<use href>` resolves to a symbol; manifest icons fetch with correct size/type; SW precache contains all new files. Not tested: real login/Mongo-backed data, the dead `syncOfflineRecords` path, real camera/mic permissions.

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
- (S3) `syncOfflineRecords()` / `#sync-button` / `#sync-icon`: the button no longer exists in `index.html` (the listener is optional-chained), so this function is dead code; its glyphs were converted anyway.
- (S3) By code reading (not tested): `updateProfileUI` also sets `textContent` on `.avatar` elements inside `#asha-patient-list`, so a language switch after the list renders would replace patient initials with the logged-in user's initials. Left alone (ASHA logic is out of S3 scope).
- (S3) Hero logo (`.hero-brand-logo`) is a 363x312 image clipped with `border-radius:50%`, so the clip is a slight ellipse; pre-existing, cosmetic.
- (S3) Duplicate `<meta name="theme-color">` is still there (see above); `GACTheme` likely only updates the first.
- (S3) Static `aria-label`/`title`/`placeholder` strings in `index.html` are English-only (only text nodes are translated).
