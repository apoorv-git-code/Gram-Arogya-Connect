# DIT walkthrough · Gram Arogya Connect

**What to tell the judges** — A patient can plan a visit, let a participating facility match that visit to its register, and separately share a health summary. A verified ASHA worker can follow up with patients assigned by a coordinator.

## Start a rehearsal

Run `npm run demo` in this project. This laptop already has the dependencies and MongoDB binary. Wait for **MongoDB connected**. The terminal prints a fresh facility key and a PowerShell line for the reviewer. Keep those off the projector.

- Open [the patient app](http://127.0.0.1:4198) in a private window and [the desk](http://127.0.0.1:4198/desk.html) in another window. Use a separate browser profile for an ASHA worker. Tabs in one profile share a login.
- Use fictional data only. The server binds to this laptop. A phone scanning a loopback doctor URL cannot reach the laptop. Use **Open shared record** for a one-laptop demonstration.
- Ctrl+C ends the rehearsal. Each run starts with a new database, encryption key and facility key. Browser storage is separate and can survive a restart. Close private windows after rehearsal.
- For another machine, install Node 24 and MongoDB, run `npm ci` and `npm ci --prefix .qa`, then set `MONGOMS_SYSTEM_BINARY` to the full path of mongod. Windows MongoDB 8.2 in Program Files is auto-detected. Run `npm run demo -- --check` for a startup test.

## Show the patient journey

1. **Sign in.** Create a patient account using a fictional email, sign in, and refresh. The app checks the HttpOnly session cookie against MongoDB through `GET /api/v1/auth/me`. Sessions last 12 hours or 30 days with Remember. Signing in again replaces the previous session.
2. **Pick a partner.** In Appointments, choose **DIT Demo PHC** under Participating facilities. A map result or manually typed name only sets a preference. Even an identical name cannot enable the partner desk.
3. **Book tomorrow.** Choose a time and save the visit. The app reserves an app slot in MongoDB and builds a QR from the random visit token. This is an app queue. Confirm actual availability with the clinic.
4. **Play the receptionist.** At the desk enter the private key and paste the pass token or scan it using a keyboard-style scanner. Check the name, date and time. Compare the patient against a fictional hospital register. With permission, enter `OPD-1042`, tick the confirmation and link. The patient pass updates to **Hospital record linked**. Use queue refresh if low-data mode is on. Clear the desk.
5. **Play the clinician.** Save a profile with a fictional age, village and blood group. In Records create a doctor QR, open the shared record, then revoke all doctor links. Reload the old link to show that access has ended. Open copies and screenshots cannot be recalled.
6. **End the session.** Select **Log out** in Profile or More and refresh. If disconnected, the browser locks locally and retries server logout on refresh after reconnecting.
7. **Recover access.** Select **Forgot password?** on the login page. Request the code for the same fictional account. Enter the eight digits printed in the demo terminal and choose a new password. The code expires in ten minutes. Sign in again. Resetting the password invalidates the session and cannot unlock earlier device-only data. See [recovery setup](RECOVERY.md).

## Try the reception dashboard, offline passes and voice

- From the sign-in page, open **Hospital desk**. Enter the temporary facility key and leave the token blank. Pick a day and filter the schedule. Patient names require a pass. For a confirmed visit today, verify the patient and choose **Check in patient**. The patient pass shows the arrival after refresh and can no longer be cancelled. Linking a register number still requires separate permission. The desk clears after two idle minutes or when the browser goes offline.
- In **Appointments**, choose **Save passes offline** and enter a unique passphrase of at least 12 characters. After the service worker installs, disconnect, reload and choose **Open saved passes** on the sign-in screen. Saving replaces this device’s previous pass snapshot. Save again after changes. Remove the copy when finished on a shared device.
- While signed in, disconnect and edit the primary profile. Choose **Save draft on device**. Reconnect, review the draft and save it online. A new sign-in, live schedule and booking require a connection.
- Open **Ask Sunita Tai**. Choose **Dictate** and review the transcript before sending. Browser speech recognition may transmit audio to its provider. Use fictional questions only. **Read aloud** and **Read each reply aloud** use installed voices matching the selected language. If unavailable, use text.

## Show worker approval

1. Note the patient PID in More. In a separate browser profile register as an ASHA worker. Submit `PHC-07` and `AS-42` from the ASHA workspace. Show that the worker has no roster while pending.
2. In a second PowerShell window in this folder, paste the exact `$env:MONGODB_URI` line printed by **this** demo run. This directs the commands to the temporary database. Run `node scripts/asha.js pending`.
3. Compare the signed-in reference, staff ID, worker name, active posting and contact against an independently held PHC roster. Confirm account control through the roster contact. The reference alone proves nothing about employment. For the demo use a fictional roster and explain who performs this check.
4. Replace the placeholders with the printed identifiers. Use the worker PID for approval and the patient PID for assignment. Confirm patient consent before assignment.

```powershell
node scripts/asha.js verify WORKER_PID DIT01 REFERENCE
node scripts/asha.js assign WORKER_PID PATIENT_PID
```

5. Sign in again as the worker. Show the assigned roster and record a follow-up. Offline work requires an earlier online roster load. Reconnect to sync. Close the second PowerShell window after rehearsal. [Review and revoke commands](README.md#field-operations) are restricted by access to the server terminal.

## Where information goes

```mermaid
flowchart LR
    P[Patient] -->|Login and profile| API[Express API]
    API --> DB[(App MongoDB)]
    P -->|Book| V[Visit pass]
    V -->|Token only| D[Partner desk]
    H[(Hospital register)] -->|Staff verifies patient and copies reference| D
    D -->|Facility key, token, consent and record number| API
    API -->|Refresh pass status| P
    P -->|Separate doctor link| C[Clinician]
    C -->|Read saved summary until expiry or revocation| API
    R[PHC coordinator] -->|Checks roster and approves| W[ASHA worker]
    W -->|Assigned follow-ups only| API
```

| Data | Stored or accessed where |
| --- | --- |
| Account, selected PHC, appointments, approvals and assignments | App MongoDB |
| Saved patient profile | App MongoDB with field encryption. The doctor link reads the latest saved summary. Anyone with the link can open it until revocation or expiry, 30 days by default. |
| Family profiles, reminders and scans | Encrypted browser storage. Excluded from the doctor link. |
| Hospital chart | Stays at the facility. The app stores an encrypted reference per visit and the time of linkage. The patient pass shows only link status. |
| Worker verification | Human review with a recorded reviewer code, decision and time. No automated registry lookup. |

## Connecting an actual partner

For a persistent setup follow [local setup](README.md#local-setup). Run `node scripts/facility-key.js` once per facility. Give the private key only to the authorized desk. Set `FACILITY_PARTNERS` in the server environment to a JSON array of the generated entries with unique stable IDs beginning with `partner-`, names and key hashes. Restart. Keep the encryption key stable. Never reuse a partner ID for a different facility. Rotate a key by replacing only its hash.

A hospital system can call the same API from its backend. Use HTTPS, `Authorization: Bearer <facility key>` and JSON. No direct database access is required.

| Request | Body | Result |
| --- | --- | --- |
| POST /api/v1/desk/visit | `{"tokenNumber":"GAC-0123456789ABCDEF"}` | Name, facility, date, time and any prior reference for that facility’s active pass |
| PUT /api/v1/desk/visit | `{"tokenNumber":"GAC-0123456789ABCDEF","recordId":"OPD-1042","consent":true}` | Links once after staff confirmation. A repeated write returns 409. Look up the pass again if the first response was lost. |

The desk excludes past dates and cancelled visits. A link records a staff assertion. It cannot validate whether the hospital record exists. Revoke doctor links separately from appointment cancellation.

**Before a pilot** agree on data use with the facility, replace the shared desk key with individual staff access and audit logs, verify registration contacts, define a correction and withdrawal process, and test the partner’s approved API in its sandbox. A live hospital connector would look up the record in that system, confirm the match, post the reference, and reconcile cancellations. This build has no live hospital chart sync, ABHA lookup, government worker registry, ambulance dispatch or remote consultation.
## Preview Sunita Tai locally

Run `npm run demo` and open [the voice preview](http://127.0.0.1:4198/voice-preview/). If you set `GAC_DEMO_PORT`, use that port instead. The page is served only by the loopback demo. No patient login is needed.

- Select a language and a reply. The source label shows whether you will hear a device voice, an installed recording or your own recording. Device voices depend on the browser and operating system.
- Under **Try a human recording**, record up to 20 seconds or choose a playable audio file under 5 MB. Use only a consenting speaker and the displayed text. Never include patient data. The local recording replaces that phrase in this browser on this demo origin until removed or storage is cleared. Reload other tabs to pick up changes.
- Download a copy before clearing storage. Review all words and pauses with a native speaker. A browser recording may be WebM or another format. Convert to MP3 before bundling.
- For approved recordings, place the MP3 in `public/audio/sunita/<language>/<id>.mp3`. Use languages `en`, `hi`, `mr` and IDs `greeting`, `booking`, `reminders`, `records`, `fallback`. Add the matching keys such as `hi/greeting` to the installed list at the end of `public/js/phrases.js`. Bump the shell revision in `public/sw.js`. Run `npm test` and check playback after an offline reload. Remove a key when the script changes until its recording is updated.
- Only exact public phrases can select recordings. Personalized replies use matching on-device speech synthesis or stay visible as text. Dictation is a separate opt-in browser feature and may use an online service.
