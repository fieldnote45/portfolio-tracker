# Portfolio permissions review

Review only. These files live outside the Supabase migrations directory. No project configuration, Auth setting or live application code is changed by this branch.

## What the client needs

The audited application at b528ab5 reads the five portfolio fields, inserts a row on first save and updates only holdings, snapshots, research_records and updated_at. It selects updated_at after saving and filters by the owner and previous timestamp. See auth.js lines 360–372 and 437–441. Deleting a holding or research company edits arrays. Restore can replace arrays, and sign-out clears local state. Password recovery updates Auth. No direct portfolio row deletion, standalone wipe endpoint or delete-account feature was found in the reviewed app. The existing foreign key cascades on deletion of an Auth user.

## Proposed change

Keep owner checks on current and new rows and require the JSON boolean false for is_anonymous. Deny missing and malformed claims. Grant authenticated clients only the required columns. Do not grant direct DELETE, TRUNCATE, REFERENCES, TRIGGER or MAINTAIN. No portfolio access for PUBLIC, anon or service_role. Table owners and administrative database roles remain privileged. The submit-feedback handler uses a separate RPC and does not need portfolio access.

The reviewed production and staging policy sets differ. Production permits owner DELETE and does not check the anonymous-session claim. Staging excludes direct deletes and checks the claim as text. The proposal replaces either policy set. It also removes unnecessary service_role privileges on this table. Check for independent administrative tools relying on those privileges before approval. No grant on another table or schema is changed. The proposal leaves differences in timestamp nullability untouched.

## Safety and evidence

- Review proposal.sql manually. It is a complete transaction with a final COMMIT. Do not use it as the test script.
- Recheck current ACLs, policies, foreign keys and service dependencies before any separately approved rollout. Verify a real permanent user JWT includes a boolean false claim in staging before rollout. Never print a token.
- For a disposable staging database only, render a rollback transaction with `python render_checks.py` or `python render_checks.py --production-shape`. The second option recreates the known production policy and privilege shape inside the lock. Neither command connects to a database. Do not execute the generated SQL on production.
- Submit the entire rendered transaction in a single staging session with stop-on-error. Use a quiet window. It obtains an exclusive table lock. It generates three disposable identities and verifies the FK cascade on one generated identity. It ends in ROLLBACK. No email is sent.
- Tests cover two independent owners, cross-account denial, forged ownership, empty-array saves, restoration, stale updates, direct deletion, anonymous role, anonymous sessions, missing UID and malformed claims, the service role and feedback RPC permissions. SQL fixtures emulate JWT claims. They do not test hosted token issuance, HTTP delivery or browser sessions.
- After rollback, compare the original ACLs and policies and check for leftover fixtures. On an error explicitly roll back the session. Keep an approved pre-change policy and grant snapshot for recovery if a future rollout is authorized.

Both transaction variants passed on staging. The project owner reports that anonymous sign-in is disabled on both projects. The connector does not expose that hosted toggle. The app has no anonymous sign-in call. Demo uses local data. The claim checks remain intentional even with the toggle disabled.
