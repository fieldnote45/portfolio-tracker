"""Emit SQL for staging review only. Does not connect to any database."""
from pathlib import Path
import sys

root = Path(__file__).resolve().parent
proposal = (root / 'proposal.sql').read_text()
tests = (root / 'checks.sql').read_text()
if not proposal.rstrip().endswith('commit;') or not tests.rstrip().endswith('rollback;'):
    raise SystemExit('Unexpected transaction boundaries')
sql = proposal.rstrip()[:-len('commit;')]
if sys.argv[1:] == ['--production-shape']:
    before = """-- Recreate only the reviewed production ACL and policy shape within this
-- locked transaction. Never commit this fixture.
lock table public.portfolio_data in access exclusive mode;
drop policy portfolio_read_own on public.portfolio_data;
drop policy portfolio_insert_own on public.portfolio_data;
drop policy portfolio_update_own on public.portfolio_data;
revoke all on public.portfolio_data from service_role;
grant truncate,trigger,references,maintain on public.portfolio_data to service_role;
grant all on public.portfolio_data to authenticated;
create policy "Users can create their own portfolio" on public.portfolio_data for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can delete their own portfolio" on public.portfolio_data for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can read their own portfolio" on public.portfolio_data for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can update their own portfolio" on public.portfolio_data for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));"""
elif not sys.argv[1:]:
    before = ''
else:
    raise SystemExit('Use no arguments or --production-shape')
sql = sql.replace('begin;\n', 'begin;\n' + 'create temp table fieldnote_rollback_guard (id int) on commit drop;\n' + before + '\n', 1) + tests
if 'commit;' in sql.lower():
    raise SystemExit('Unexpected COMMIT')
print(sql)
