-- Her first name (12-19): the column, its check, and the exact statements the edge function's Postgres store
-- (supabase/functions/server/index.tsx, postgresBestieStore.firstName / setFirstName) runs, run as it runs them.
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'not ok - %', label; end if;
  raise notice 'ok - %', label;
end $$;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000010a1', 'n1@example.test'), ('00000000-0000-0000-0000-0000000010a2', 'n2@example.test');
insert into bestie.members (id, home_area, adult_confirmed_at) values
  ('00000000-0000-0000-0000-0000000010a1', 'Dubai Marina', now()), ('00000000-0000-0000-0000-0000000010a2', 'Deira', now());

set role service_role;
select pg_temp.check((select first_name from bestie.members where id = '00000000-0000-0000-0000-0000000010a1') is null, 'a new Member has no name');
update bestie.members set first_name = 'Sara' where id = '00000000-0000-0000-0000-0000000010a1';
select pg_temp.check((select first_name from bestie.members where id = '00000000-0000-0000-0000-0000000010a1') = 'Sara', 'service_role saves her name');
select pg_temp.check((select first_name from bestie.members where id = '00000000-0000-0000-0000-0000000010a2') is null, 'and no one else''s');
update bestie.members set first_name = null where id = '00000000-0000-0000-0000-0000000010a1';
select pg_temp.check((select first_name from bestie.members where id = '00000000-0000-0000-0000-0000000010a1') is null, 'and removes it');
reset role;

do $$ begin
  update bestie.members set first_name = repeat('a', 31) where id = '00000000-0000-0000-0000-0000000010a1';
  raise exception 'not ok - a 31-letter name was stored';
exception when check_violation then raise notice 'ok - the check refuses more than 30 letters';
end $$;
do $$ begin
  update bestie.members set first_name = ' Sara' where id = '00000000-0000-0000-0000-0000000010a1';
  raise exception 'not ok - an untrimmed name was stored';
exception when check_violation then raise notice 'ok - the check refuses an untrimmed name';
end $$;
do $$ begin
  update bestie.members set first_name = '' where id = '00000000-0000-0000-0000-0000000010a1';
  raise exception 'not ok - an empty name was stored';
exception when check_violation then raise notice 'ok - the check refuses an empty name';
end $$;

-- A signed-in Member sees only her own row (members_own), so another Member never sees her name.
update bestie.members set first_name = 'Sara' where id = '00000000-0000-0000-0000-0000000010a1';
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000010a2', true);
select pg_temp.check((select count(*) from bestie.members where first_name = 'Sara') = 0, 'another Member cannot see her name');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000010a1', true);
select pg_temp.check((select first_name from bestie.members where id = '00000000-0000-0000-0000-0000000010a1') = 'Sara', 'she can see her own');
do $$ begin
  update bestie.members set first_name = 'Noor' where id = '00000000-0000-0000-0000-0000000010a1';
  if found then raise exception 'not ok - authenticated changed a name directly'; end if;
  raise notice 'ok - authenticated cannot change a name directly';
exception when insufficient_privilege then raise notice 'ok - authenticated cannot change a name directly';
end $$;
rollback;

\echo 'MEMBER FIRST NAME TESTS PASSED'
