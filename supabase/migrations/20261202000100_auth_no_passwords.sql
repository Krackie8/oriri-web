-- DEC-034: Oriri has no passwords. Closes the known gap: the auth API still let anyone create an
-- account with a password (signUp) or add one later (updateUser / password recovery).
-- Turning off email sign-ups would also stop Join's email link, so instead every password is
-- dropped as it is written: the account is still created (it can sign in by email link or
-- Google, like any Member), but the password it was given never works.
-- Additive. No data changes: on 2026-12-02 no live account has a password.

set local lock_timeout = '5s';

create or replace function public.auth_drop_password() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(new.encrypted_password, '') <> '' then
    new.encrypted_password := '';
  end if;
  return new;
end $$;

-- Only the auth server writes auth.users. Nobody calls this through the API.
revoke execute on function public.auth_drop_password() from public, anon, authenticated, service_role;
grant execute on function public.auth_drop_password() to supabase_auth_admin;

create trigger auth_no_passwords
before insert or update of encrypted_password on auth.users
for each row execute function public.auth_drop_password();
