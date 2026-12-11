# Fieldnote private company fundamentals

This Edge Function fetches a selected NSE/BSE company's profile, latest quarterly filing, and shareholding from DalalOS. The browser never receives the DalalOS API key. Supabase verifies the signed-in user's JWT, and the function additionally checks that its user ID matches `FIELDNOTE_ALLOWED_USER_ID`.

## Supabase secrets

Set these in **Supabase Dashboard → Edge Functions → Secrets**:

- `DALALOS_API_KEY`: the API key created in the DalalOS dashboard.
- `FIELDNOTE_ALLOWED_USER_ID`: the UUID of the one Fieldnote account allowed to use this private data feed. Find it in **Authentication → Users → UID**.

Do not put either value in `index.html`, `auth.js`, `supabase-config.js`, or any GitHub file.

## Deploy

Deploy this directory as the Edge Function named `research-fundamentals` with JWT verification enabled (the default). The function only accepts browser requests from `https://fieldnote45.github.io` and authenticated requests for the allowlisted user.

The browser caches successful results for 12 hours per account and ticker. A lookup makes up to three DalalOS requests: profile, financial statements, and shareholding. Data may be delayed; the form reports the profile/filing dates and links to the source filing where available. Fields the source does not provide stay empty for manual research.

