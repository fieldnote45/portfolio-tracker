# Fieldnote commercial launch checklist

Complete separately before charging users. Record evidence, an owner and approval date for each item.

## Hosting and operations

- [ ] Review [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Select hosting that explicitly permits commercial SaaS and authenticated financial workspaces. Verify data regions, costs, support, availability and deletion terms.
- [ ] Isolate staging and production. Test HTTPS, security headers, domain ownership, sign-in redirects, backup restoration, monitoring, incident response and rollback on staging. Pin and audit external scripts.
- [ ] Plan history retention and growth limits. Resolve concurrent writes across devices and test migration with fictional legacy backups.

## Market data and financial content

- [ ] Inventory Yahoo Finance, the CORS proxy, Cityfort, bank filings and every linked source. Obtain documented rights for commercial use, each exchange, display, redistribution, storage, caching, derived metrics and exports. Confirm attribution, delay labels and quotas. Disable unlicensed feeds.
- [ ] Review proxy data handling. Use an approved data path with request limits, currency and symbol checks, timeouts, freshness indicators and outage tests. Keep provider credentials server-side.
- [ ] Obtain qualified review for relevant markets including India. Check the scope of research analyst and investment adviser rules, disclosures, conflicts, advertising, consumer terms and complaint handling. Review projections and examples for misleading claims or implied recommendations.

## Privacy and security

- [ ] Map holdings, notes, drafts, authentication, telemetry and third-party transfers. Review applicable privacy obligations, notices, consent, data minimization, retention, access, deletion and breach response with counsel. Include device storage after sign-out.
- [ ] Validate [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) for anonymous access and two separate staging users. Test reads, inserts, upserts, updates, deletes and edge functions. Require authorization server-side. Inspect bundles, logs and history for secrets.
- [ ] Test session expiry, logout on shared devices, recovery, rate limits, dependency integrity, malicious imports, spreadsheet formula injection, backup handling and accessibility. Document remaining risks and get sign-off before launch.
