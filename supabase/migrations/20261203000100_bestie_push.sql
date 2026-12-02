-- DEC-038 morning push nudge: the browsers a Member asked to be reminded on, and what was sent to her each day.
-- Additive. Only service_role reaches these tables (RLS on, no policies), like the other bestie tables.
-- The 07:30 Dubai schedule is a release step, not part of this migration.

set local lock_timeout = '5s';

-- One row per browser. A browser that signs in as another Member moves to her (the endpoint is unique).
create table bestie.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references bestie.members(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  failures integer not null default 0
);
create index push_subscriptions_member_idx on bestie.push_subscriptions (member_id);

-- One row per Member per Dubai day: a second run that day sends nothing.
create table bestie.push_sends (
  member_id uuid not null references bestie.members(id) on delete cascade,
  sent_on date not null,
  kind text not null check (kind in ('daily', 'miss_you')),
  sent_at timestamptz not null default now(),
  primary key (member_id, sent_on)
);

alter table bestie.push_subscriptions enable row level security;
alter table bestie.push_sends enable row level security;
revoke all on bestie.push_subscriptions, bestie.push_sends from public, anon, authenticated;
grant select, insert, update, delete on bestie.push_subscriptions to service_role;
grant select, insert on bestie.push_sends to service_role;
