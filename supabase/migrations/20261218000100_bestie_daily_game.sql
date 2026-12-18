-- Bestie game, step 1 (DEC-064): the daily game. The days her ring closed and their best grade, her badges,
-- one surprise-drop roll per Suggestion, the first-breath offer and her profile photo, plus the first-breath
-- Catalogue item. Additive. Only service_role reaches the new tables (RLS on, no policies), like the other bestie tables.

set local lock_timeout = '5s';

-- Declaration order is the order of grades, so greatest() keeps the higher one.
create type bestie.day_grade as enum ('light', 'full', 'big');

-- One row per Member per Dubai day her ring closed. The grade only goes up.
create table bestie.closed_days (
  member_id uuid not null references bestie.members(id) on delete cascade,
  day date not null,
  grade bestie.day_grade not null,
  closed_at timestamptz not null,
  primary key (member_id, day)
);

-- A badge she earned. An undone surprise drop keeps its row with undone_at set, so the key can drop again.
create table bestie.member_badges (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references bestie.members(id) on delete cascade,
  badge_key text not null,
  completion_id uuid references bestie.completions(id) on delete set null,
  earned_at timestamptz not null,
  undone_at timestamptz
);
-- A Member holds a badge once; two taps at once cannot award it twice.
create unique index member_badges_one_live on bestie.member_badges (member_id, badge_key) where undone_at is null;
create index member_badges_completion_idx on bestie.member_badges (completion_id) where completion_id is not null;

-- The one roll of the surprise-drop dice for a Suggestion (badge_key is null when nothing dropped).
create table bestie.drop_rolls (
  suggestion_id uuid primary key references bestie.suggestions(id) on delete cascade,
  badge_key text,
  rolled_at timestamptz not null
);

alter table bestie.members add column first_breath_offered_at timestamptz, add column photo_path text;

alter table bestie.closed_days enable row level security;
alter table bestie.member_badges enable row level security;
alter table bestie.drop_rolls enable row level security;
revoke all on bestie.closed_days, bestie.member_badges, bestie.drop_rolls from public, anon, authenticated;
grant select, insert, update on bestie.closed_days to service_role;
grant select, insert, update on bestie.member_badges to service_role;
grant select, insert on bestie.drop_rolls to service_role;

-- The first-breath minute: generated from FIRST_BREATH_ITEM in supabase/functions/server/catalogueSeed.ts (a test checks it).
insert into bestie.catalogue_items
  (slug, title, pillars, kind, cost_aed, duration_min, energy_fit, goals, is_outdoor, is_light, is_fallback)
values
  ('firstbreath', 'One minute to breathe', '{mindset}'::bestie.pillar[], 'mindset', 0, 1, '{low,steady,high}'::bestie.energy[], '{recharge,unwind,focus}'::bestie.goal[], false, true, false);
