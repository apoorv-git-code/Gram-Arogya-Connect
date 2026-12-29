# Password recovery

## Hackathon demo

Use a local MongoDB database with synthetic accounts only. Set these two lines in the server's `.env` and restart with `npm start`.

```dotenv
NODE_ENV=development
RESET_DEMO_CONSOLE=true
```

1. Register a test account and return to the login screen.
2. Select **Forgot password?**, enter the registered phone or email and select **Send code**.
3. Read the eight-digit code from the server terminal. Demo mode skips SMS and email. Restarting the process invalidates demo codes.
4. Enter the code and the new password twice. Save it and sign in again. The former password and session are invalid.

Keep the demo server private. Anyone who can read the terminal can use a demo code. Leave `RESET_DEMO_CONSOLE=false` outside this demo.


## Direct email delivery with Resend

When configured, Resend handles email accounts. Phone recovery still uses the SMS webhook. Existing login IDs and Remember Me sessions remain supported. The server can send the 8-digit reset code directly through Resend. Configure these server environment variables:

```dotenv
RESET_HMAC_KEY=<64-character random hex key>
RESEND_API_KEY=<your Resend API key>
RESET_FROM_EMAIL=<verified sender, for example Gram Arogya <noreply@yourdomain.com>>
```

Generate `RESET_HMAC_KEY` once with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. The sender/domain must be verified with the email provider. Keep all three values server-side and never commit them. Codes expire after ten minutes.

## Connecting a delivery service

Configure a trusted messaging gateway on the server. Recovery returns HTTP 503 without a configured delivery route or a database connection.

| Setting | Value |
| --- | --- |
| `RESET_WEBHOOK_URL` | HTTPS endpoint for your email/SMS gateway |
| `RESET_WEBHOOK_TOKEN` | Bearer credential accepted by the gateway |
| `RESET_HMAC_KEY` | Independent random 32-byte secret encoded as 64 hex characters, shared across application instances |

Generate the key once with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Keep it in your secret store. Rotation invalidates outstanding codes.

The server sends an HTTPS POST with `Authorization: Bearer <RESET_WEBHOOK_TOKEN>` and `Content-Type: application/json`. The gateway must accept a single valid recipient, preserve leading zeros, avoid recording codes or credentials in logs, and respond with a 2xx status within eight seconds. It must deliver only to the specified login address or phone. Example body with synthetic data follows.

```json
{"loginId":"patient@example.test","code":"01234567","expiresInSeconds":600}
```

Registration currently accepts a self-reported phone or email. Before using real patient data, verify contact ownership during onboarding, check existing accounts and provide a staffed process for unreachable numbers, shared devices and recycled contact details. A reset establishes control over the delivery channel. It does not establish a worker's identity.

## What the app does

- `POST /api/v1/auth/forgot-password` accepts `loginId` and returns the same 202 response for registered and unknown identifiers. Delivery starts in the background. Operators should monitor delivery failures. Users can request another code after one minute.
- MongoDB stores a keyed digest of the code with a ten-minute expiry and five attempts per issuance. A fresh code replaces the previous one. Per-process IP limits allow six requests and fifteen reset submissions in ten minutes.
- `POST /api/v1/auth/reset-password` takes `loginId`, `code` as a string and `password` of 8–256 characters. A successful update consumes the challenge, changes the password salt and hash, and invalidates the server session. The user signs in again.
- **Device-only data** remains encrypted under the original password. Resetting the account cannot recover that password or decrypt previously saved family profiles, reminders or scans. The patient account and its server-side records remain intact.

Run `node --test tests/recovery.js` to test the controller with a simulated gateway. See the [OWASP password recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) for deployment review.
