-- "Ideas from Members" (spec 2026-12-26-own-activities, part 2). The ideas are counted live from bestie.own_activities;
-- only what Khairul or Ren decided about one is stored here. Nothing about a Member, and no words of hers.
create table bestie.activity_ideas (
  -- A key from activityWords.ts, and the Pillar Members put it in.
  activity text not null check (activity ~ '^[a-z0-9_]{1,40}$'),
  pillar bestie.pillar not null,
  -- 'use': a lead to check and write up for the Catalogue. 'no': not for Bestie. Nothing is suggested from here by itself.
  decision text not null check (decision in ('use', 'no')),
  decided_by uuid, -- no foreign key, like catalogue_reviews: the record must outlive deleted accounts
  decided_at timestamptz not null default now(),
  primary key (activity, pillar)
);
alter table bestie.activity_ideas enable row level security;
alter table bestie.activity_ideas force row level security;
-- The edge function only: no Member and no signed-in admin reads it directly.
revoke all on bestie.activity_ideas from public, anon, authenticated;
grant select, insert, update, delete on bestie.activity_ideas to service_role;
