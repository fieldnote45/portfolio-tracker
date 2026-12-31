# Fieldnote45 feedback review

The Fieldnote45 production project defaults to enabled for https://fieldnote45.github.io. Set FEEDBACK_ENABLED=false to pause it. Other projects default to disabled.
The existing main-menu dialog lives in habits.js. Demo links to ?feedback=1 for sign-in. Only signed-in users submit.
The handler requires a bearer token, verifies it with Supabase Auth /user and rejects anonymous users. Only category and message reach the database RPC.
Copy only writes to the clipboard or shows selectable text. Drafts stay in the
open dialog on error and disappear when the dialog is discarded.

## Verification before release

1. Run `node --test tests/feedback.mjs` (Node 24). These tests use a simulated form and database transport with the real handler.
2. In a disposable Supabase environment apply supabase/migrations/20261231140000_feedback.sql as postgres in one transaction. Confirm pg_cron is available. Run tests/feedback.sql on the empty test table. It rolls back the fixtures. Verify the fieldnote-feedback-expiry job in Cron and its successful runs.
3. Deploy submit-feedback in that environment with the supplied config. Set FEEDBACK_ORIGIN to the exact test web origin without a trailing slash. Check that submission fails with FEEDBACK_ENABLED unset. Set FEEDBACK_ENABLED=true only for the test environment. The Edge runtime needs its built-in SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. Never copy a server key into frontend config, repository files or logs.
4. Point a test copy of supabase-config.js at that environment with its publishable key. Open the menu in ?demo=1 and in a signed-in browser. Check Login to submit opens sign-in, then submit a fictional message after signing in. Check unauthenticated POST returns 401. Check Table Editor → public → feedback for exactly one new row and three columns. Check the request payload, offline retry, rapid double click, repeated text, Copy with clipboard denied and the 500-character boundary. Verify that anonymous and signed-in Data API requests cannot select, insert, delete or call receive_feedback.
5. Before production approval, confirm only the owner has privileged dashboard and database access. SQL grants cannot exclude other project administrators or database owners. Check any existing privileged functions and exports. The app provides no read/delete endpoint. Use Table Editor to inspect and delete rows as owner. Treat messages as untrusted plain text.

## Controls and release

- The timestamp doubles as the primary key for dashboard deletion. Cron removes rows aged 90 days or more on the next minute tick. Check job failures. Platform logs and backups follow their own retention. The code does not log bodies. Free text can contain information a visitor voluntarily types.
- Duplicate category and trimmed text are blocked across signed-in users for 10 minutes. A duplicate response reveals a recent match to someone who knows the exact input. Shared limits are 20 saves/minute and 200/hour, plus 60 POST attempts/minute per warm worker. A busy sender can temporarily exhaust shared capacity. Origin checking limits browser access only. No IP address or tracking token is stored by the application.
- For a new deployment, repeat the migration and function deployment on the intended project. Set FEEDBACK_ORIGIN to the actual origin (for GitHub Pages, https://fieldnote45.github.io), verify Cron, then enable FEEDBACK_ENABLED=true and release the reviewed frontend. Refresh the habits.js cache on release. To pause submissions set FEEDBACK_ENABLED=false. Keep Cron running.
- No external paid provider is required. Monitor Supabase free-tier usage.
