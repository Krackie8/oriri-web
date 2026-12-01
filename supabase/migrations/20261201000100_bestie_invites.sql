-- #99 Ambassador invite link (DEC-032): a Member's private code, and who joined through it.
-- Additive. Only service_role reaches these tables (RLS on, no policies), like the other bestie tables.

set local lock_timeout = '5s';

-- A Member has at most one active code; revoking keeps the row so old links stay attributable.
create table bestie.invite_codes (
  code text primary key,
  member_id uuid not null references bestie.members(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index invite_codes_one_active_idx on bestie.invite_codes (member_id) where revoked_at is null;

-- One row per invitee: she can only ever have been invited once, and never by herself.
create table bestie.invites (
  invitee_id uuid primary key references bestie.members(id) on delete cascade,
  inviter_id uuid not null references bestie.members(id) on delete cascade,
  code text not null references bestie.invite_codes(code) on delete cascade,
  joined_at timestamptz not null,
  check (inviter_id <> invitee_id)
);
create index invites_inviter_idx on bestie.invites (inviter_id);

alter table bestie.invite_codes enable row level security;
alter table bestie.invites enable row level security;
grant select, insert, update on bestie.invite_codes, bestie.invites to service_role;
