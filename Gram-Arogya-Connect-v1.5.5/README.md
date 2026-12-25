# Gram Arogya Connect 2.0

Mobile-first PWA for patients and ASHA workers. The repository retains the existing Gram-Arogya-Connect-v1.5.5 deployment path. Use synthetic data during evaluation.

## Local setup

Use Node 22.13+ or Node 24, npm and a running MongoDB instance. In this directory run the following in PowerShell.

    npm ci
    Copy-Item .env.example .env
    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

Set ENCRYPTION_KEY in .env to the generated value and configure MONGODB_URI. Keep the same key across restarts and deployments. Preserve existing keys when upgrading. Never overwrite an existing .env. Without a stable key, previously encrypted profiles cannot be recovered. MongoDB is required for registration and sign-in.

    npm test
    npm start

Open http://localhost:4000. Use HTTPS for remote access, set NODE_ENV=production, CLIENT_ORIGIN and PUBLIC_BASE_URL to match the public site, and configure one trusted proxy hop for the current hosting setup. The server supports SSL_KEY_PATH and SSL_CERT_PATH for direct TLS.

## What to try

- Choose English, Hindi or Marathi before sign-in. Register, sign in and select a PHC by location, town or manual entry. Searches use OpenStreetMap services. Some dynamic messages remain in English.
- Save a dated visit and open its token QR. The queue represents app reservations only. Check with the facility directly. Existing undated rows stay in MongoDB and cannot be placed on a calendar without a date.
- Use the family selector to add an authorized dependent on this device. Use distinct names. Appointments store the dependent name under the account. The account holder controls all bookings. Dependent profiles, daily checklists and prescription photos stay in encrypted browser storage tied to the account password. Clearing browser storage or losing the original password can lose them. Photos are compressed copies. Keep originals.
- Open Records to print a summary or save one encrypted offline passport per browser. Unlock it on the login screen using the separate passphrase. Saving replaces the last snapshot. Refresh it after a change. Offline reopening requires an earlier successful app-shell installation.
- Save the account profile before creating a doctor link. Anyone holding that link can see the latest saved profile until expiry. RECORD_SHARE_DAYS defaults to 30. Local scans, dependent profiles and local reminders are excluded. No live ABHA integration.
- More includes device preview, family, Sunita Tai, dark mode, low-data mode and logout. Low-data mode stops live queue updates. Refresh manually. Browser dictation and speech vary by device. Reminders operate inside the app. Sunita Tai offers navigation help only.
- Visit notes are for clinician review. Camera and microphone checks are local previews. Emergency links open the dialler. There is no ambulance dispatch, live remote consultation, automated diagnosis or prescription OCR.

## Field operations

Register as a worker and retrieve the user ID from More. A trusted coordinator must verify the worker and assign each patient after checking identity and consent. Run these commands on the server connected to the intended database.

    node scripts/asha.js verify WORKER_PID
    node scripts/asha.js assign WORKER_PID PATIENT_PID
    node scripts/asha.js unassign WORKER_PID PATIENT_PID
    node scripts/asha.js revoke WORKER_PID

Sign in again after verification. Revocation retains assignments. Remove assignments separately when needed. Load the roster online before working offline. Sync pending visit completions when connected and confirm before clearing browser storage.

## Release checks

Run npm test, review indexes on a database copy, test real devices and review privacy, storage retention and access logs before processing real health information. Confirm external service agreements and clinic workflows separately. Bump the shell revision in public/sw.js after changing cached files. Historical report and suggestions files describe previous builds.
