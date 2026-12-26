-- Own activities (spec 2026-12-26): something a Member did that Bestie did not suggest. She types it and picks one Pillar.
-- Its own table, so nothing that reads a Day plan sees it. Personal, like a Completion: it goes with her account.
create table bestie.own_activities (
  -- Named by her browser, so a save that is sent twice is stored once.
  id uuid primary key,
  member_id uuid not null references bestie.members(id) on delete cascade,
  -- The Dubai date she added it.
  day date not null,
  -- Her words. Only she sees them.
  body text not null check (char_length(body) <= 80 and btrim(body) <> ''),
  pillar bestie.pillar not null,
  -- What the word list picked out of them: a key from activityWords.ts and a Home area. Null when it knew nothing.
  activity text check (activity ~ '^[a-z0-9_]{1,40}$'),
  area text check (char_length(area) between 1 and 60),
  with_someone boolean not null default false,
  photo_path text,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index own_activities_member_idx on bestie.own_activities (member_id, created_at desc);

alter table bestie.own_activities enable row level security;
alter table bestie.own_activities force row level security;
create policy own_activities_own on bestie.own_activities for select to authenticated using (member_id = (select auth.uid()));
revoke all on bestie.own_activities from public, anon, authenticated;
grant select on bestie.own_activities to authenticated;
grant all on bestie.own_activities to service_role;

-- The ledger takes a second kind of source. Every row still has exactly one, so no point is without a reason.
alter table bestie.points add column own_activity_id uuid references bestie.own_activities(id);
alter table bestie.points
  drop constraint points_has_completion,
  add constraint points_one_source check (num_nonnulls(completion_id, own_activity_id) = 1);
-- One award and at most one reversal, as for a Completion. An own activity has one Pillar.
create unique index points_own_one_award on bestie.points (own_activity_id) where reason = 'completion';
create unique index points_own_one_reversal on bestie.points (own_activity_id) where reason = 'undo';
