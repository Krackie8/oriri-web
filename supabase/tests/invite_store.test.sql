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
select pg_temp.check((select count(*) from bestie.invite_codes where member_id = '00000000-0000-0000-0000-00000000099a') = 0, 'her codes go with her account');
select pg_temp.check((select count(*) from bestie.invites where inviter_id = '00000000-0000-0000-0000-00000000099a' or invitee_id = '00000000-0000-0000-0000-00000000099b') = 0, 'her invites go with her account');

-- 6. The exact statements of postgresInviteStore and postgresJoinStore (index.tsx), as service_role.
--    A = inviter 04a1, B = invitee 04a2, C = invitee 04a3.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000004a1', 'store-a@example.test'),
  ('00000000-0000-0000-0000-0000000004a2', 'store-b@example.test'),
  ('00000000-0000-0000-0000-0000000004a3', 'store-c@example.test');
insert into bestie.members (id, city, adult_confirmed_at) values
  ('00000000-0000-0000-0000-0000000004a1', 'dubai', now()),
  ('00000000-0000-0000-0000-0000000004a2', 'dubai', now());
-- C is an auth user but not a Member.

begin;
set local role service_role;
-- isMember
select pg_temp.check((select count(*) from (select 1 from bestie.members where id = '00000000-0000-0000-0000-0000000004a1') t) = 1, 'isMember: a Member is found');
select pg_temp.check((select count(*) from (select 1 from bestie.members where id = '00000000-0000-0000-0000-0000000004a3') t) = 0, 'isMember: a non-Member is not');
-- activeCode: none yet
select pg_temp.check((select count(*) from (select code from bestie.invite_codes where member_id = '00000000-0000-0000-0000-0000000004a1' and revoked_at is null) t) = 0, 'activeCode: none before the first ask');
-- addCode
with r as (insert into bestie.invite_codes (code, member_id, created_at) values ('storecode1', '00000000-0000-0000-0000-0000000004a1', '2026-12-01T10:00:00.000Z')
  on conflict do nothing returning code)
select pg_temp.check((select count(*) from r) = 1, 'addCode: a fresh code is stored');
with r as (insert into bestie.invite_codes (code, member_id, created_at) values ('storecode1', '00000000-0000-0000-0000-0000000004a2', '2026-12-01T10:00:00.000Z')
  on conflict do nothing returning code)
select pg_temp.check((select count(*) from r) = 0, 'addCode: a duplicate code returns nothing');
with r as (insert into bestie.invite_codes (code, member_id, created_at) values ('storecode2', '00000000-0000-0000-0000-0000000004a1', '2026-12-01T10:00:00.000Z')
  on conflict do nothing returning code)
select pg_temp.check((select count(*) from r) = 0, 'addCode: a second active code for the same Member returns nothing');
-- activeCode, codeOwner
select pg_temp.check((select code from bestie.invite_codes where member_id = '00000000-0000-0000-0000-0000000004a1' and revoked_at is null) = 'storecode1', 'activeCode: finds her code');
select pg_temp.check((select member_id from bestie.invite_codes where code = 'storecode1' and revoked_at is null) = '00000000-0000-0000-0000-0000000004a1', 'codeOwner: an active code has an owner');
select pg_temp.check((select count(*) from (select member_id from bestie.invite_codes where code = 'nosuchcode' and revoked_at is null) t) = 0, 'codeOwner: an unknown code has none');
-- addInvite (twice)
insert into bestie.invites (invitee_id, inviter_id, code, joined_at)
values ('00000000-0000-0000-0000-0000000004a2', '00000000-0000-0000-0000-0000000004a1', 'storecode1', '2026-12-01T11:00:00.000Z')
on conflict (invitee_id) do nothing;
insert into bestie.invites (invitee_id, inviter_id, code, joined_at)
values ('00000000-0000-0000-0000-0000000004a2', '00000000-0000-0000-0000-0000000004a1', 'storecode1', '2026-12-01T12:00:00.000Z')
on conflict (invitee_id) do nothing;
-- countJoined
select pg_temp.check((select count(*) from bestie.invites where inviter_id = '00000000-0000-0000-0000-0000000004a1') = 1, 'addInvite and countJoined: credited once');
-- revokeCodes
update bestie.invite_codes set revoked_at = '2026-12-01T13:00:00.000Z' where member_id = '00000000-0000-0000-0000-0000000004a1' and revoked_at is null;
select pg_temp.check((select count(*) from (select member_id from bestie.invite_codes where code = 'storecode1' and revoked_at is null) t) = 0, 'revokeCodes: the old code has no owner any more');
select pg_temp.check((select count(*) from (select code from bestie.invite_codes where member_id = '00000000-0000-0000-0000-0000000004a1' and revoked_at is null) t) = 0, 'revokeCodes: she has no active code');
with r as (insert into bestie.invite_codes (code, member_id, created_at) values ('storecode2', '00000000-0000-0000-0000-0000000004a1', '2026-12-01T13:00:00.000Z')
  on conflict do nothing returning code)
select pg_temp.check((select count(*) from r) = 1, 'addCode: after revoking, a new code is stored');
select pg_temp.check((select count(*) from bestie.invites where inviter_id = '00000000-0000-0000-0000-0000000004a1') = 1, 'countJoined: the woman credited under the old code stays counted');
commit;

-- 7. Deleting the INVITEE's account removes her invites row, and leaves the inviter's codes.
delete from auth.users where id = '00000000-0000-0000-0000-0000000004a2';
select pg_temp.check((select count(*) from bestie.invites where invitee_id = '00000000-0000-0000-0000-0000000004a2') = 0, 'her invites row goes with the invitee''s account');
select pg_temp.check((select count(*) from bestie.invite_codes where member_id = '00000000-0000-0000-0000-0000000004a1') = 2, 'the inviter keeps her codes');

\echo INVITE STORE TESTS PASSED
