-- Own activities: the table's bounds, the ledger's second source, and the statements postgresBestieStore runs.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAIL: %', what; end if;
  raise notice 'ok - %', what;
end $$;
create or replace function pg_temp.raises(stmt text, what text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'ok - % (%)', what, sqlerrm; return; end;
  raise exception 'FAIL: % (statement succeeded: %)', what, stmt;
end $$;
set client_min_messages = notice;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000ea1', 'own1@example.test'), ('00000000-0000-0000-0000-000000000ea2', 'own2@example.test');
insert into bestie.members (id, home_area, adult_confirmed_at) values
  ('00000000-0000-0000-0000-000000000ea1', 'Jumeirah', now()), ('00000000-0000-0000-0000-000000000ea2', 'Deira', now());

set role service_role;
insert into bestie.own_activities (id, member_id, day, body, pillar, activity, area, with_someone, created_at) values
  ('00000000-0000-0000-0000-000000000eb1', '00000000-0000-0000-0000-000000000ea1', '2026-12-26', 'Met Sara at JLT for padel', 'move', 'padel', 'Jumeirah Lake Towers (JLT)', true, '2026-12-26T05:00:00Z'),
  ('00000000-0000-0000-0000-000000000eb2', '00000000-0000-0000-0000-000000000ea2', '2026-12-26', 'Repotted my plants', 'mindset', null, null, false, '2026-12-26T05:00:00Z');

-- 1. Bounds.
select pg_temp.raises(format($q$insert into bestie.own_activities (id, member_id, day, body, pillar) values (gen_random_uuid(), '00000000-0000-0000-0000-000000000ea1', '2026-12-26', %L, 'move')$q$, body), what)
from (values (repeat('a', 81), '81 characters are refused'), ('   ', 'blank words are refused')) v(body, what);
select pg_temp.raises($q$insert into bestie.own_activities (id, member_id, day, body, pillar) values ('00000000-0000-0000-0000-000000000eb1', '00000000-0000-0000-0000-000000000ea1', '2026-12-26', 'again', 'move')$q$, 'one id is stored once');

-- 2. The ledger: exactly one source, one award, one reversal.
insert into bestie.points (member_id, pillar, amount, reason, own_activity_id, created_at)
  values ('00000000-0000-0000-0000-000000000ea1', 'move', 5, 'completion', '00000000-0000-0000-0000-000000000eb1', '2026-12-26T05:00:00Z');
select pg_temp.raises($q$insert into bestie.points (member_id, pillar, amount, reason) values ('00000000-0000-0000-0000-000000000ea1', 'move', 5, 'completion')$q$, 'points with no source are refused');
select pg_temp.raises($q$insert into bestie.points (member_id, pillar, amount, reason, own_activity_id) values ('00000000-0000-0000-0000-000000000ea1', 'move', 5, 'completion', '00000000-0000-0000-0000-000000000eb1')$q$, 'a second award is refused');
insert into bestie.points (member_id, pillar, amount, reason, own_activity_id, created_at)
  select member_id, pillar, -amount, 'undo', own_activity_id, '2026-12-26T06:00:00Z' from bestie.points
  where own_activity_id = '00000000-0000-0000-0000-000000000eb1' and member_id = '00000000-0000-0000-0000-000000000ea1' and reason = 'completion';
select pg_temp.raises($q$insert into bestie.points (member_id, pillar, amount, reason, own_activity_id) values ('00000000-0000-0000-0000-000000000ea1', 'move', -5, 'undo', '00000000-0000-0000-0000-000000000eb1')$q$, 'a second reversal is refused');
select pg_temp.check((select sum(amount) = 0 and count(*) = 2 from bestie.points where own_activity_id = '00000000-0000-0000-0000-000000000eb1'), 'an undo cancels the award');

-- 3. The row as the store reads it: the day as text, and whether it was ever paid.
select pg_temp.check((select to_char(o.day, 'YYYY-MM-DD') = '2026-12-26' and o.pillar::text = 'move'
    and exists (select 1 from bestie.points p where p.own_activity_id = o.id and p.reason = 'completion')
  from bestie.own_activities o where o.id = '00000000-0000-0000-0000-000000000eb1'), 'the store read');
reset role;

-- 4. Privacy: a Member sees only her own, writes nothing, and anon sees nothing.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000ea1', false);
select pg_temp.check((select count(*) = 1 and bool_and(member_id = '00000000-0000-0000-0000-000000000ea1') from bestie.own_activities), 'she reads only her own');
select pg_temp.raises($q$update bestie.own_activities set body = 'x'$q$, 'she cannot write directly');
reset role;
set role anon;
select pg_temp.raises($q$select * from bestie.own_activities$q$, 'anon reads nothing');
reset role;

-- 5. Her account goes, and takes the entries and their points with it.
delete from auth.users where id = '00000000-0000-0000-0000-000000000ea1';
select pg_temp.check((select count(*) = 0 from bestie.own_activities where member_id = '00000000-0000-0000-0000-000000000ea1')
  and (select count(*) = 0 from bestie.points where member_id = '00000000-0000-0000-0000-000000000ea1'), 'deleting her account deletes both');
delete from auth.users where id = '00000000-0000-0000-0000-000000000ea2';
do $$ begin raise notice 'OWN ACTIVITY TESTS PASSED'; end $$;
