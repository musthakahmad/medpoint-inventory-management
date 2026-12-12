# MedPoint MSG91 customer OTP

The customer login popup reads its widget configuration from the MSG91 dashboard each time it opens. The OTP widget token and widget ID are browser-side widget values; the MSG91 account Authkey, Supabase service-role key, and bridge secret are server-only.

## Server environment values

Add these to local `.env.local` for local development and to Vercel under **Project Settings → Environment Variables** for Production, Preview, and Development:

- `MSG91_AUTHKEY` — MSG91 account Authkey. Keep it server-only.
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service-role key. Keep it server-only.
- `MEDPOINT_MSG91_SESSION_SECRET` — a long, random secret used to derive the private Supabase customer credential. Generate a different value for production and local development.

The API also reads the already-configured `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Do not prefix any secret with `VITE_`. After adding or changing Vercel variables, redeploy the project.

For local use, restart `npm run dev` after changing `.env.local`; the Vite server exposes the same `/api/msg91/session` endpoint as the Vercel function.

## What happens during sign-in

1. MSG91 loads live settings, renders the configured captcha, and sends/verifies the OTP.
2. The browser sends only MSG91's verified access token to `/api/msg91/session`.
3. The server validates that token with MSG91, provisions or refreshes a customer-only Supabase Auth account, and returns a Supabase session. The service-role key and Authkey never go to the browser.
4. The existing customer order, history, and prescription-upload code uses that Supabase session and its row-level security.

For phone sign-in, Supabase's **Phone** provider can remain disabled: the server keeps the confirmed phone on the customer account and uses a non-deliverable `@phone.medpoint.invalid` email alias for Supabase's email/password session exchange. MSG91 remains the only OTP sender. Keep Supabase's Email provider enabled (it is enabled by default); do not enter MSG91 credentials into Twilio fields.

Existing owner or staff Auth accounts cannot be converted by this bridge. A verified contact already associated with a non-customer account is rejected to avoid changing staff credentials.

## Check integration updates later

The generated version marker lives at `.msg91/otp-widget.json`. From the project root, run:

```sh
node scripts/check-version.mjs --project .
```

It compares this integration's recorded version and core-file checksum with the latest OTP Widget Builder release. The core file is vendor-generated; keep custom UI and app logic in the surrounding MedPoint files.
