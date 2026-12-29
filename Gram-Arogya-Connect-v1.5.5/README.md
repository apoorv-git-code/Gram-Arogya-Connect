# Gram Arogya Connect 2.0

Mobile-first PWA for patients and ASHA workers. The repository retains the existing Gram-Arogya-Connect-v1.5.5 deployment path. Use synthetic data during evaluation.

Run `npm run demo` for an isolated rehearsal. See the [DIT walkthrough](DIT-WORKFLOW.md) for setup, the two QR flows, ASHA review and the facility API. See [password recovery](RECOVERY.md) for demo codes and gateway configuration.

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

- Choose English, Hindi or Marathi before sign-in. Register, sign in and select a PHC by location, town or manual entry. Searches use Google Places. Some dynamic messages remain in English.
- Save a dated visit and open its token QR. The queue represents app reservations only. Check with the facility directly. Existing undated rows stay in MongoDB and cannot be placed on a calendar without a date.
- Use the family selector to add an authorized dependent on this device. Use distinct names. Appointments store the dependent name under the account. The account holder controls all bookings. Dependent profiles, daily checklists and prescription photos stay in encrypted browser storage tied to the account password. Clearing browser storage or losing the original password can lose them. Photos are compressed copies. Keep originals.
- Open Records to print a summary or save one encrypted offline passport per browser. Unlock it on the login screen using the separate passphrase. Saving replaces the last snapshot. Refresh it after a change. Offline reopening requires an earlier successful app-shell installation.
- Save the account profile before creating a doctor link. Anyone holding that link can see the latest saved profile until expiry or revocation from Records. RECORD_SHARE_DAYS defaults to 30. Local scans, dependent profiles and local reminders are excluded. No live ABHA integration.
- More includes device preview, family, Sunita Tai, dark mode, low-data mode and logout. Low-data mode stops live queue updates. Refresh manually. Browser dictation and speech vary by device. Reminders operate inside the app. Sunita Tai offers navigation help only.
- Visit notes are for clinician review. Camera and microphone checks are local previews. Emergency links open the dialler. There is no ambulance dispatch, live remote consultation, automated diagnosis or prescription OCR.

## Google Maps in Find PHC

No keys are required for the default flow. Search by town or choose nearby PHCs to open Google Maps. Return to the picker and enter the name and village. Maps URLs do not return selections to the app.

For optional embedded maps and automatic listings, enable Maps Embed API and Places API (New) in a billing-enabled Google Cloud project. Set these values in the local .env and hosting environment, then restart the app.

- GOOGLE_MAPS_EMBED_KEY is visible in the browser. Restrict it to Maps Embed API and the exact website referrers used for the app, including http://127.0.0.1:4001/* for this preview if needed.
- GOOGLE_MAPS_SERVER_KEY stays on the server. Restrict it to Places API (New) and the server's outbound IPs. Set request quotas before enabling live traffic. Never reuse the embed key for this setting.

Google receives map requests and submitted searches or device coordinates. Do not enter patient details in facility searches. Manual entry remains available without keys. Review Google Maps Platform terms and publish appropriate user terms and privacy disclosures before launch.

## Field operations

1. Register as an ASHA worker and sign in. In the ASHA workspace, submit the facility and staff codes used by your coordinator's roster. For a synthetic demo try `PHC-07` and `AS-42`. The worker can see the application reference while waiting. The server blocks access to patient lists and visit sync until approval.
2. A trusted operator runs `node scripts/asha.js pending` on the server connected to the intended database. Keep this output private. Have the worker show the signed-in screen and staff ID in person. Match the worker PID and reference to the pending request. Check the name, active assignment, facility, staff code and contact against the PHC's independent roster. Confirm account ownership via the roster contact. Reject mismatches. The reference identifies an application and does not establish identity. There is no government registry integration.
3. Use your own reviewer code for the decision. Server access controls who can run these commands. The reviewer code is a recorded label. The app logs each decision, time and roster codes on the account, and invalidates its current session. A unique index limits approval to one account per facility and staff code pair. Use consistent roster codes.

```powershell
node scripts/asha.js verify WORKER_PID REVIEWER_CODE REFERENCE
node scripts/asha.js reject WORKER_PID REVIEWER_CODE REFERENCE
node scripts/asha.js assign WORKER_PID PATIENT_PID
node scripts/asha.js unassign WORKER_PID PATIENT_PID
node scripts/asha.js revoke WORKER_PID REVIEWER_CODE
```

Sign in again after review. A declined or revoked worker can submit a new request. Assign patients individually only after confirming consent and coverage. Revocation blocks new requests but cannot erase data already viewed offline. Remove old assignments with `unassign` before any reapproval. Previously verified accounts retain access on upgrade. Review those separately and revoke any that need a fresh check. Load the roster online before working offline. Sync pending visit completions when connected and confirm before clearing browser storage.

## Release checks

Run npm test, review indexes on a database copy, test real devices and review privacy, storage retention and access logs before processing real health information. Confirm external service agreements and clinic workflows separately. Bump the shell revision in public/sw.js after changing cached files. Historical report and suggestions files describe previous builds.
