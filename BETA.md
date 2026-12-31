# Fieldnote45 V3.4.1 student pilot

Run a 20–25 minute session with 5–10 students. The goal is to see whether beginners can explain a business, record a falsifiable idea and revisit it without being told what to buy.

## Before the session

- [ ] Get separate approval for the pilot environment. Use an isolated local copy of this branch or an approved staging build. Keep production credentials and real holdings out of the pilot. Do not point a test sign-in at production.
- [ ] For a local demo, serve the checkout on loopback, for example with `python -m http.server 8080 --bind 127.0.0.1`. Open `http://127.0.0.1:8080/?demo=1`. For sign-in screen testing, use the test harness or a staging configuration. The ordinary sign-in route uses the configured Supabase project.
- [ ] Recruit first-time researchers, including at least two phone users. Include a keyboard-only session. Explain participation is optional, the data is fictional and no investment decision is expected.
- [ ] Agree on a private feedback channel, who can read it and when pilot notes will be deleted. Ask for consent. Use anonymous participant codes. Avoid collecting names, logins, portfolio information or screen recordings.
- [ ] Start each student with a fresh demo. Check that it shows three companies, one overdue review and two upcoming reviews. Explain that exiting or refreshing resets the demo.

## Give students these tasks

- [ ] Choose **Try Demo**. Open **Reviews due** and identify the overdue company. Explain its original idea and what changed.
- [ ] In **Beginner Research**, create a fictional company. Explain what it sells, identify a risk and say what would change your mind. Leave an unknown figure blank. Save the snapshot and find the next review date. Confirm all four first steps are complete.
- [ ] Compare the latest Reed & Vale and Fernfold Paper snapshots. Explain one ratio with the info card. Compare mismatched years and explain why no comparison is shown for those figures.
- [ ] Open a valuation scenario. Change one assumption and explain why the result is hypothetical.
- [ ] Add a dated observation that challenges the thesis. Confirm the review date stays unchanged. Save a review with a 30-day interval and find the new date in the agenda.
- [ ] Export Reed & Vale version 1. Check that FY2025 appears, that the latest company review is labelled separately and that no account details appear. Use the print preview to check page breaks.
- [ ] Copy an optional suggestion or bug using **Feedback**. Share it only if comfortable. Exit and reopen the demo to confirm the sample records reset.

## Record outcomes and decide whether to expand

- [ ] Record task, device class, completed unaided / with help / blocked, time and one anonymised observation. Ask which instruction was confusing and which evidence might change their view.
- [ ] Suggested pilot target: at least 80% independently save a guided snapshot, find a due review and identify the correct report version. Report the actual counts as well as percentages.
- [ ] Pause the pilot for any account crossover, unexpected data transmission, missing saved records, incorrect review date or report from the wrong snapshot. Reproduce using fictional inputs and retest before resuming.
- [ ] Prioritise repeated stumbling points. Retest fixes with two students and delete pilot notes on the agreed date. Complete [commercial launch checks](LAUNCH.md) separately before any paid release.

## Implementation and privacy notes

- V3 uses the existing JSON records. No new SQL or RLS change is required. Each newly completed form records `researchMode`. Older V2 snapshots cannot reliably identify the form used. They still count toward company, risk and review milestones. Risk and invalidation must both exist on one saved snapshot. Drafts do not count. Dismissal is per account and browser.
- Journal entries are stored in the company's optional `evidence` array. Adding evidence does not change versions, previous reviews or the next review date. The agenda uses the stored schedule and local calendar date. The report includes the selected version plus separately labelled original reasoning and latest company review. It excludes the account, holdings and journal. Inspect any free text and source paths before sharing.
- Demo records, drafts and checklist state stay in memory. Demo mode skips Supabase initialization and market lookups. Backup restore and JSON backup are disabled. Static hosting and existing asset requests may still create access logs.
- Feedback is copy-only. No endpoint is active. The clipboard can persist or sync between devices. If automatic collection is later approved, configure a dedicated endpoint and retention period, disclose the recipient and processing before submission, and require an explicit submit action. Accept only an allowlisted category and a message of up to 500 characters. Reject unexpected fields and sensitive text. Do not attach identifiers, account data, session tokens or analytics. Rate-limit requests and suppress request body logging. Restrict reads to designated reviewers, deny public table access, keep server credentials off the client, test access controls and deletion on staging, then obtain separate approval to enable it.

## Reliability checks for the pilot organiser

Use the isolated browser fixtures or an approved test environment with fictional accounts. The demo has no cloud status or JSON restore.

| Dashboard status | What to check |
| --- | --- |
| Saving | An edit is waiting for confirmation. Leave the page open. |
| Synced | A successful account read or confirmed write matches the current copy. This does not continuously monitor other devices. |
| Saved locally | The portfolio is synced but research is only available on this device. Export a JSON backup before clearing browser data. |
| Offline/failed | Check the detail for whether a local copy was saved. If storage failed, keep the page open and export a backup. Reconnect and verify the status again. |
| Conflict | Download the local copy before reopening the account. Compare it with the cloud copy. There is no automatic merge. |

- [ ] Download a CSV with a fictional name containing a comma, quotes and a line break, plus a ticker beginning with spaces and a formula marker. Check the text stays in one cell and a negative gain remains numeric. Fieldnote prefixes formula-like text with an apostrophe. Spreadsheet import settings can affect whether the apostrophe is visible. Check the intended spreadsheet application before distributing reports.
- [ ] Export a JSON backup with fictional holdings, history and a reviewed company. Change a holding and restore the file. Confirm the original quantity and review return. Use JSON for recovery because CSV omits research and changes how some text is represented.
- [ ] Cancel a restore and try malformed JSON. Verify that the displayed records, device cache and test account remain unchanged. Switch accounts during a pending file read and verify the second account receives nothing.
- [ ] Verify a legacy backup without research replaces holdings and history only. An empty research list also preserves current research. A nonempty list replaces research on confirmation. Check the destination account first because backups are portable.
- [ ] Keep exported files private. They contain unencrypted records and notes. Remove fictional test downloads after the pilot.

## Password recovery before inviting testers

- Check Authentication → URL Configuration. The Site URL and an exact redirect entry should both be `https://fieldnote45.github.io/portfolio-tracker/`. Review the older GitHub Pages entry separately and remove it only after confirming it is unused and obtaining approval.
- Keep the Reset password template linked to `{{ .ConfirmationURL }}`. This static client uses Supabase's browser implicit flow. It accepts a recovery fragment, strips it from history and asks Supabase to validate the user before showing the change form. A refresh discards the in-memory session. Request a fresh link after refreshing. Do not log, share or screenshot callback URLs.
- The form waits a minute between requests on a page. Supabase enforces the actual limits. At review time the dashboard showed 30 recovery requests per IP per five minutes. The [default mail service](https://supabase.com/docs/guides/auth/auth-smtp) restricts delivery to team members and two emails per hour across the project. Arrange approved custom SMTP before relying on recovery for external testers. Never invite students to the project team for email access.
- Only with separate authorization and a dedicated test account, verify delivery, the destination and account shown, reset, explicit sign-in and logout. Check that reusing an expired link cannot open the workspace. The browser suite simulates these flows without sending mail or modifying real accounts.

## Reproduce the checks

With Node, Playwright and Chrome available, run the eight suites from the repository root. The browser tests intercept requests and use fictional data.

```sh
node --test tests/unit.cjs
node tests/quotes.cjs
node tests/browser.cjs
node tests/pilot.cjs
node tests/sync.cjs
node tests/coverage.cjs
node tests/learn.cjs
node tests/trends.cjs
```

Run `node tests/pilot.cjs --screenshots` to regenerate the [desktop and mobile screenshots](docs/pilot/).
