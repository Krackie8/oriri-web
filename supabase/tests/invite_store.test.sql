-- #99 Ambassador invite link: the tables behind it, and the exact statements the edge function's
-- Postgres store runs against them, run as it runs them (service_role).
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'not ok - %', label; end if;
  raise notice 'ok - %', label;
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000099a', 'inviter@example.test'),
  ('00000000-0000-0000-0000-00000000099b', 'invitee@example.test');
insert into bestie.members (id, city, adult_confirmed_at) values
  ('00000000-0000-0000-0000-00000000099a', 'dubai', now()),
  ('00000000-0000-0000-0000-00000000099b', 'dubai', now());

-- 1. One active code per Member; revoking frees her to have a new one.
do $$ begin
  set local role service_role;
  insert into bestie.invite_codes (code, member_id) values ('AAAA1111', '00000000-0000-0000-0000-00000000099a');
  begin
    insert into bestie.invite_codes (code, member_id) values ('BBBB2222', '00000000-0000-0000-0000-00000000099a');
    raise exception 'not ok - second active code accepted';
  exception when unique_violation then raise notice 'ok - a second active code for the same Member is refused';
  end;
  update bestie.invite_codes set revoked_at = now() where code = 'AAAA1111' and revoked_at is null;
  insert into bestie.invite_codes (code, member_id) values ('BBBB2222', '00000000-0000-0000-0000-00000000099a');
  raise notice 'ok - after revoking, a new code is accepted';
end $$;
select pg_temp.check((select count(*) from bestie.invite_codes where member_id = '00000000-0000-0000-0000-00000000099a') = 2,
  'the revoked code is kept beside the new one');

-- 2. Recording an invite twice leaves one row.
begin;
set local role service_role;
insert into bestie.invites (invitee_id, inviter_id, code, joined_at)
values ('00000000-0000-0000-0000-00000000099b', '00000000-0000-0000-0000-00000000099a', 'BBBB2222', '2026-12-01T08:00:00.000Z')
on conflict (invitee_id) do nothing;
insert into bestie.invites (invitee_id, inviter_id, code, joined_at)
values ('00000000-0000-0000-0000-00000000099b', '00000000-0000-0000-0000-00000000099a', 'BBBB2222', '2026-12-01T09:00:00.000Z')
on conflict (invitee_id) do nothing;
commit;
select pg_temp.check((select count(*) from bestie.invites where invitee_id = '00000000-0000-0000-0000-00000000099b') = 1,
  'recording the same invitee twice gives one row');
select pg_temp.check((select joined_at from bestie.invites where invitee_id = '00000000-0000-0000-0000-00000000099b') = '2026-12-01T08:00:00.000Z',
  'the first join time stands');

-- 3. She cannot invite herself.
do $$ begin
  set local role service_role;
  insert into bestie.invites (invitee_id, inviter_id, code, joined_at)
  values ('00000000-0000-0000-0000-00000000099a', '00000000-0000-0000-0000-00000000099a', 'BBBB2222', now());
  raise exception 'not ok - self-invite accepted';
exception when check_violation then raise notice 'ok - an invite from a Member to herself is refused';
end $$;

-- 4. The browser's role reaches neither table.
begin;
set local role authenticated;
select pg_temp.check(not has_table_privilege('bestie.invite_codes', 'select'), 'authenticated cannot select invite_codes');
select pg_temp.check(not has_table_privilege('bestie.invites', 'select'), 'authenticated cannot select invites');
rollback;
do $$ begin
  set local role authenticated;
  perform 1 from bestie.invites;
  raise exception 'not ok - authenticated read invites';
exception when insufficient_privilege then raise notice 'ok - authenticated select on invites is refused';
end $$;

-- 5. Deleting the inviter's account removes her codes and her invites.
delete from auth.users where id = '00000000-0000-0000-0000-00000000099a';
select pg_temp.check((select count(*) from bestie.invite_codes) = 0, 'her codes go with her account');
select pg_temp.check((select count(*) from bestie.invites) = 0, 'her invites go with her account');

\echo INVITE STORE TESTS PASSED
