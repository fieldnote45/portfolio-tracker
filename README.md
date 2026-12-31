# Fieldnote

Live site: https://fieldnote45.github.io/portfolio-tracker/

Fieldnote keeps your portfolio tracker and your company research workspace together. The holdings view tracks quantities, average cost, current quotes, profit/loss, and daily values and a transfer-adjusted change chart. The Research workspace lets you study companies without owning them, save thesis notes and company metrics, create dated snapshots, and record later reviews.

## Enable private research sync

The research workspace stores data with the same per-user access rules as the existing portfolio row. Run [supabase-research-migration.sql](./supabase-research-migration.sql) once in the Supabase SQL Editor to add the research data field. Until then, sign-in and holdings continue working, while research is saved in the current browser and the app will show that cloud sync is not enabled.

## Data notes

Include a reporting period and source when recording company metrics. Fieldnote is a personal research journal.

### Quote configuration and recovery

- The default is manual entry. In My holdings, choose **Set price**, enter a positive price in rupees and confirm. The displayed time for a manual price is the entry time. A failed refresh keeps the saved price and time. A missing quote stays unavailable.
- Enable the existing Yahoo Finance connector only if the operator has confirmed permission for the intended use and for routing requests through `proxy.cors.dev`. The public setting `window.FIELDNOTE_QUOTES_AUTHORIZED = true` in the existing client configuration enables both ticker search and price lookup. It grants no provider rights. Never put credentials in this file. The proxy receives the search text or ticker. Demo mode skips live requests regardless of this setting.
- With permission, automatic refresh checks eligible NSE/BSE stock and ETF prices at sign-in. It skips manual prices, fresh prices and recent checks for 15 minutes. **Refresh prices** requests all supported holdings. **Retry** checks one row. The app combines simultaneous requests for the same ticker, reuses a successful quote for 15 seconds and allows up to 12 search and quote requests per minute per page. Large portfolios may require another refresh after the limit resets.
- Each request times out after 12 seconds. HTTP 429 pauses requests for at least a minute and respects longer readable Retry-After values. There is no automatic retry loop. Browsers can hide response details when a cross-origin request is blocked. Check the browser Network panel for the failed chart request to distinguish connectivity from CORS. Never share authentication headers or account information.
- Run `node tests/quotes.cjs` with Playwright and Chrome for fictional price, outage, recovery and mobile checks. The tests do not contact the provider.

Your account data is not stored in this GitHub repository. Use Backup to export your data as JSON.

## Research V2

Beginner Research guides you through five steps. Save draft keeps one unfinished worksheet per account in this browser. Reopen Beginner Research to continue. Drafts are outside cloud sync and JSON backup. On shared computers use a private browser session and export completed work first. Advanced Research keeps the full worksheet. Use New snapshot for another observation. Unknown figures can stay blank.

Compare companies uses matching sector and period text (ignoring case and extra spaces). Use consistent sector names, fiscal calendars, units and accounting bases. Verify those against the original reports. Valuation multiples require the same quote date or a supplied manual valuation date. Financial companies omit industrial leverage and operating measures. Select a later version in Thesis progress before recording your evaluation. Reviews update the company schedule from the local completion date. Intervals are in days. Use a new active snapshot to reopen closed research.

Scenario assumptions are independent of reported figures. The calculator compounds EPS annually, multiplies by the exit P/E and calculates annualized change from the starting price. It excludes dividends, fees and taxes. Attaching a model to a form saves it when you save the snapshot. Saving from details creates another dated version with the prior figures and source dates.

## Transfers and performance

- Create an INR Cash holding with price ₹1 and quantity equal to the balance. Change quantity to record a deposit or withdrawal.
- The default quantity change transfers securities into or out of the portfolio at their entered current price. Removing a holding records a withdrawal. To buy or sell with tracked cash, edit the security quantity, choose a cash holding and enter the trade price. Use zero quantity to sell all. The cash balance updates automatically. Maintain the remaining average cost yourself. Fees, splits, dividends and backdating have no dedicated transaction types.
- Market change equals the change in value less signed external transfers. The percentage uses the previous snapshot value, not a time-weighted return. The chart starts at zero on the first displayed tracked day. A period containing legacy values falls back to clearly labelled unadjusted totals. Quotes older than 24 hours are marked stale, including non-trading days. Unknown quote times stay unknown.
- Transactions sit under daily history. CSV and print reports show portfolio values. JSON backups include snapshots, transactions and completed research.

## Upgrade and verification

No new SQL, credentials or RLS changes. Existing holdings, snapshots and research_records JSON arrays keep their shapes. New holdings metadata, daily flows, review intervals and research fields are optional. Legacy snapshots are never assigned invented transfers. If today's old snapshot is updated its original value is retained as legacyValue. History now persists beyond the former 90-day cutoff to retain transfers. Monitor row size, browser storage and retention before launch. Older clients can prune history or overwrite changes. Avoid concurrent edits and back up JSON before upgrading. If research_records is absent, the existing setup above still applies.

Run `node --test tests/unit.cjs`. With Chrome and Playwright available, run `node tests/browser.cjs`. The browser suite intercepts network requests and supplies fictional users, portfolio rows and quotes. It cannot verify live authentication, RLS, provider access or deployment. See [commercial launch checklist](LAUNCH.md).
