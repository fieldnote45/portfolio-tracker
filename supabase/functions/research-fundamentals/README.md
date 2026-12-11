# Fieldnote public company fundamentals

This Edge Function fetches public filing-based fundamentals from Cityfort's read-only MCP service. It is available to every signed-in Fieldnote user. Supabase verifies the signed-in user's JWT; no per-user allowlist or provider API key is required. The existing `FIELDNOTE_ALLOWED_USER_ID` and `DALALOS_API_KEY` secrets are not read or changed by this function.

## Data coverage and attribution

Cityfort covers a limited set of Indian listed companies and provides filing-based fundamentals in ₹ crore, with reporting periods, update dates, and a company-page link. Every saved research snapshot keeps the Cityfort link and period for attribution. Show the source link and period when displaying these figures.

Cityfort does not provide share price, market capitalization, P/E, P/B, EV/EBITDA, FII/DII ownership, or operating-profit figures through this service. Those fields remain blank rather than being inferred. For banks, some industrial metrics are not applicable. Data may be delayed or incomplete; check the linked filing before relying on it. The provider's terms and education-only notice are at https://cityfort.in/api-terms.

## Deploy

Deploy this directory as the Edge Function named `research-fundamentals` with JWT verification enabled. It only accepts browser requests from `https://fieldnote45.github.io` and requires a valid authenticated Supabase user. The browser caches public fundamentals per ticker for 12 hours.

No provider credentials are needed.
