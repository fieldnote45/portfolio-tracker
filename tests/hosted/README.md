# Hosted browser checks — staging only

**Status: prepared, not authorized to run.** This is a manual GitHub Actions job on a disposable Ubuntu runner. It starts an isolated loopback copy of the app, exercises the real staging Auth, database, feedback function and Mailtrap sandbox, then exits. No Windows process, site deployment, migrations or production configuration are required.

## 1. Protect the preview before supplying credentials

1. In the repository open Settings → Environments → New environment. Name it `fieldnote45-staging`. If GitHub already created an empty environment, configure it fully first.
2. For deployment branches and tags choose **Selected branches and tags**. Add one **branch** rule, exactly `preview/v4.7-beta-audit`. Remove every other rule and all tag rules. Do not use wildcards. Do not allow main.
3. Under deployment protection, require the individual repository owner as the **only** reviewer. Disable administrator bypass. Enable **Prevent self-review** when a second trusted write-access collaborator can dispatch. With this setting the owner must review a collaborator's request. A sole owner cannot both dispatch and approve with self-review prevention enabled. Keep it pending until a trusted dispatcher is available. Do not use another reviewer as a substitute.
4. Protect the exact branch with a ruleset. Require reviewed pull requests for changes, dismiss stale approvals and prohibit force pushes and deletion. Restrict changes to trusted maintainers. Review the workflow, both test scripts and app code at the requested SHA before approval. Reject requests from other workflows. The environment branch rule alone does not limit which workflow on that branch may request access.
5. Under Settings → Actions → General, retain read-only workflow token permissions and disable Actions creating or approving pull requests. Keep step and runner debug logging off. Only the pinned checkout action is needed. Do not configure duplicate secrets at repository or organization scope.
6. Use only included public-repository Ubuntu runner capacity, an existing free staging project and an existing free Mailtrap sandbox. Do not authorize paid overages.

## 2. Prepare two disposable users

Use the staging project only. Confirm its dashboard project name before every edit. In Authentication → Users select or provision two separate, confirmed email/password users with different random passwords, local parts made of lowercase letters, digits, dot, underscore, plus or hyphen, and the reserved domain `fieldnote.example`. After owner approval, the worker signs in to both accounts with their own credentials before starting Chromium. It checks the two confirmed identities, fills only blank or missing display_name fields with fictional names, reads the names back, and signs out both setup sessions locally. Existing names are preserved. No admin credential is needed. Use staging-only identities with no valuable data. Do not use personal mailboxes or reuse production credentials. If a previous test password is unavailable, provision a new disposable user through the staging dashboard and save its credentials in the protected staging environment.

A is used for two browser sessions, one feedback record and a temporary cash holding. B is used for password recovery. Sign-out can revoke all sessions for those users. A successful run removes the test holding through the UI. Snapshot history and one fictional feedback entry can remain. B's password is temporarily changed to an in-memory random password, restored through the authenticated API and checked with a fresh login. If interrupted after replacement, reset B privately in staging and update its environment secret before considering another dispatch. Never post the password, recovery URL or email contents.

## 3. Add environment secrets

Open Settings → Environments → fieldnote45-staging → Environment secrets → Add secret. Enter each exact name below separately. Paste raw single-line values in GitHub only. No quotes or extra whitespace. The URL, publishable key and Mailtrap IDs are deliberately secrets here so the runner does not print them as step environment metadata.

| Name | Source and instructions |
| --- | --- |
| STAGING_SUPABASE_URL | Staging Supabase dashboard → Connect → Project URL. Copy the HTTPS project origin with no trailing slash. The worker checks a pinned digest of the staging origin before any network test. |
| STAGING_SUPABASE_PUBLISHABLE_KEY | Same staging project → Settings → API Keys → Publishable key. Use the modern publishable key. The worker rejects legacy JWTs and privileged keys. |
| STAGING_USER_A_EMAIL | Authentication → Users → A. Copy A's confirmed fictional email. |
| STAGING_USER_A_PASSWORD | Enter the password set privately for A. Supabase cannot reveal an existing password. |
| STAGING_USER_B_EMAIL | Authentication → Users → B. Copy B's confirmed fictional email. Its recovery messages must reach the sandbox. |
| STAGING_USER_B_PASSWORD | Enter B's current password. It must satisfy the staging password policy when restored. |
| MAILTRAP_API_TOKEN | Mailtrap → API Tokens. Create a dedicated sandbox API token with the least read access to the selected test inbox and its message contents. Do not grant sending, production mail or administration rights. If the token cannot be safely scoped, stop. SMTP credentials are not API tokens. |
| MAILTRAP_ACCOUNT_ID | In the Mailtrap sandbox account, copy the numeric account ID used by its API. Do not substitute the project ID. |
| MAILTRAP_INBOX_ID | In Email Sandbox open the dedicated inbox and copy the numeric inbox/sandbox ID from its API integration page. Use the same inbox as staging Auth SMTP. |

Do not provide a database password, management token, service-role key, GitHub personal access token or SMTP password to Actions. Keep Mailtrap sandbox SMTP credentials only in staging Auth. Disable forwarding and link rewriting. Use the standard Supabase reset template with an English reset/recovery subject and the direct confirmation link. The test reads a new email matching the address, subject and request time and requires the pinned Auth verification endpoint with the exact loopback redirect. Inbox listing and reading HTML source must both be available on the free plan. No message is sent to a real recipient by the workflow.

## 4. Add environment variables and check the return address

Open the same environment → Environment variables → Add variable. Only these two non-sensitive loopback addresses belong in Variables.

| Name | Required format |
| --- | --- |
| STAGING_APP_URL | HTTP origin using hostname localhost and port 3000. No path or trailing slash. |
| STAGING_AUTH_REDIRECT_URL | The same loopback origin followed by exactly one slash. No query or fragment. |

In the staging Supabase dashboard, Authentication → URL Configuration must allow the exact root return URL. Use it as the staging Site URL and add the exact URL to Redirect URLs. Avoid wildcards. Confirm the staging feedback function is enabled for the matching origin without the slash. The worker rewrites only the in-memory copy of the reset destination on Ubuntu. It excludes the repository Supabase configuration, serves the SDK locally, disables live feeds and restricts browser requests. It will stop on a different project origin or an unexpected return address. No persistent production edits.

## 5. Manual dispatch prerequisites — do not run during setup

GitHub requires a workflow_dispatch entry at the same workflow path on the default branch before manual dispatch becomes available. This preview does not change main. After separate approval, review a default-branch registration change for `.github/workflows/hosted-staging.yml` with an always-skipped job, no credentials and no repository access. The selected preview ref supplies the real job with its exact branch and approval guards. Check existing Pages/deployment triggers before any main change. Do not push a registration change if that would cause an unapproved deployment.

Only after the owner authorizes a test, a trusted dispatcher may select **Hosted staging browser checks** and the exact preview branch. The owner must verify the SHA and approve the pending environment request. The job checks the recorded owner approval via the read-only Actions API before checkout and secret use. It rejects reruns. A new approved dispatch is required for each attempt. No tag, push, pull-request, schedule or production job is defined.

The automation permits only contents:read and actions:read. Browser credentials are passed only to the final step. The wrapper discards browser stdout/stderr, registers masks, and reports fixed phase names. No artifacts, screenshots, videos, traces, credential files or mail bodies are published. Keep logs private from any extra debugging. Revocation is checked by rejecting a refresh after sign-out. A previously issued short-lived access token may remain valid until expiry. Two independent Chromium contexts model devices and check persistence after a new sign-in, not live streaming.
