-- DEC-034: no account can hold a password, whether it is set at sign-up or added later.
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'not ok - %', label; end if;
  raise notice 'ok - %', label;
end $$;

-- 1. Sign-up with a password (as the auth server writes it): the account is made, the password is not kept.
set role supabase_auth_admin;
insert into auth.users (id, email, encrypted_password)
values ('00000000-0000-0000-0000-0000000000a1', 'pw@example.test', '$2a$10$abcdefghijklmnopqrstuv');
reset role;
select pg_temp.check((select encrypted_password from auth.users where id = '00000000-0000-0000-0000-0000000000a1') = '',
  'a password given at sign-up is dropped');

-- 2. An email-link or Google sign-up is untouched.
set role supabase_auth_admin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a2', 'link@example.test');
reset role;
select pg_temp.check((select coalesce(encrypted_password, '') from auth.users where id = '00000000-0000-0000-0000-0000000000a2') = '',
  'an account with no password is created as before');

-- 3. Adding a password later (updateUser or password recovery) is dropped too.
set role supabase_auth_admin;
update auth.users set encrypted_password = '$2a$10$abcdefghijklmnopqrstuv' where id = '00000000-0000-0000-0000-0000000000a2';
reset role;
select pg_temp.check((select encrypted_password from auth.users where id = '00000000-0000-0000-0000-0000000000a2') = '',
  'a password added later is dropped');

-- 4. Other updates (sign-in times, metadata) still go through.
set role supabase_auth_admin;
update auth.users set last_sign_in_at = '2026-12-02T08:00:00Z' where id = '00000000-0000-0000-0000-0000000000a2';
reset role;
select pg_temp.check((select last_sign_in_at from auth.users where id = '00000000-0000-0000-0000-0000000000a2') = '2026-12-02T08:00:00Z',
  'other updates to the account still apply');

-- 5. The API roles cannot call the function.
select pg_temp.check(not has_function_privilege('anon', 'public.auth_drop_password()', 'execute'), 'anon cannot run it');
select pg_temp.check(not has_function_privilege('authenticated', 'public.auth_drop_password()', 'execute'), 'authenticated cannot run it');

delete from auth.users where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2');
