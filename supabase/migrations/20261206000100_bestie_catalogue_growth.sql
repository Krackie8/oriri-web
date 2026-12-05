-- Growing the Catalogue (spec 2026-12-05), step 1: the schema. One intake queue every candidate venue goes through
-- (Overture, Ren's links, Member suggestions), the area centres the SQL needs to name a point's area, the per-slug
-- switches for the trusted lane, and the source columns on places. Additive. Later parts of this file add the door
-- functions and the Admin reads.

set local lock_timeout = '5s';

-- ===== 1. Places: the Overture source and its id =====
-- The inline check from 20261122000200 is named places_source_check by Postgres.
alter table bestie.places drop constraint places_source_check;
alter table bestie.places
  add constraint places_source_check check (source in ('google', 'foursquare', 'manual', 'overture'));
alter table bestie.places add column overture_id text;
alter table bestie.places add constraint places_overture_id_key unique (overture_id);

-- ===== 2. The intake queue =====
-- One row per candidate. priority: 1 Ren's link, 2 Member suggestion, 3 Overture. An Overture row is only queued with
-- everything the task needs to go and look (its id, website and position).
create table bestie.catalogue_intake (
  id uuid primary key default gen_random_uuid(),
  route text not null check (route in ('overture', 'ren', 'member')),
  priority smallint not null check (priority in (1, 2, 3)),
  name text check (char_length(name) between 1 and 200),
  website text check (website like 'https://%'),
  area text,
  lat numeric(9,6),
  lng numeric(9,6),
  overture_id text unique,
  overture_category text,
  overture_confidence numeric(4,3) check (overture_confidence between 0 and 1),
  pillar text check (pillar in ('move', 'meal', 'mindset', 'meet_up')),
  submitted_by uuid,
  note text check (char_length(note) <= 280),
  state text not null default 'queued' check (state in ('queued', 'taken', 'done', 'dropped', 'failed')),
  outcome text,
  taken_by_run uuid references bestie.catalogue_runs(id),
  tries smallint not null default 0,
  place_id uuid references bestie.places(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catalogue_intake_overture_complete check (
    route <> 'overture' or (overture_id is not null and website is not null and lat is not null and lng is not null))
);
create index catalogue_intake_queue_idx on bestie.catalogue_intake (priority, created_at) where state = 'queued';
create index catalogue_intake_run_idx on bestie.catalogue_intake (taken_by_run);
create index catalogue_intake_place_idx on bestie.catalogue_intake (place_id);

-- ===== 3. Area centres =====
-- Seeded from AREA_CENTRES in supabase/functions/server/areas.ts (one row per area). The radius is how far from its
-- centre a point still counts as that area.
create table bestie.area_centres (
  area text primary key,
  lat numeric(9,6) not null,
  lng numeric(9,6) not null,
  radius_km numeric(4,1) not null default 3 check (radius_km > 0)
);
insert into bestie.area_centres (area, lat, lng) values
  ('Al Barsha', 25.113, 55.2),
  ('Al Furjan', 25.027, 55.15),
  ('Al Quoz', 25.14, 55.23),
  ('Al Sufouh', 25.1, 55.16),
  ('Al Wasl / City Walk', 25.205, 55.26),
  ('Arabian Ranches', 25.055, 55.27),
  ('Bluewaters', 25.08, 55.12),
  ('Bur Dubai', 25.253, 55.295),
  ('Business Bay', 25.186, 55.265),
  ('DAMAC Hills', 25.025, 55.25),
  ('Deira', 25.27, 55.32),
  ('DIFC', 25.212, 55.28),
  ('Discovery Gardens', 25.04, 55.14),
  ('Downtown Dubai', 25.195, 55.275),
  ('Dubai Creek Harbour', 25.2, 55.345),
  ('Dubai Hills Estate', 25.11, 55.245),
  ('Dubai Marina', 25.08, 55.14),
  ('Dubai Silicon Oasis', 25.125, 55.385),
  ('Dubai South', 24.89, 55.16),
  ('Dubai Sports City', 25.04, 55.22),
  ('Emirates Hills', 25.07, 55.17),
  ('Jumeirah', 25.21, 55.25),
  ('Jumeirah Beach Residence (JBR)', 25.078, 55.134),
  ('Jumeirah Lake Towers (JLT)', 25.07, 55.145),
  ('Jumeirah Village Circle (JVC)', 25.06, 55.21),
  ('Jumeirah Village Triangle (JVT)', 25.045, 55.19),
  ('Karama', 25.245, 55.305),
  ('Meydan', 25.16, 55.3),
  ('Mirdif', 25.22, 55.42),
  ('Motor City', 25.045, 55.24),
  ('Palm Jumeirah', 25.115, 55.14),
  ('The Greens & The Views', 25.095, 55.175),
  ('The Springs / Meadows / Lakes', 25.065, 55.16),
  ('Town Square', 25.015, 55.29),
  ('Umm Suqeim', 25.145, 55.2);

-- The area a point is in: the nearest centre whose radius holds it (haversine, km), else 'Dubai (other)'.
create function bestie.area_for(p_lat numeric, p_lng numeric) returns text
  language sql stable security invoker set search_path = '' as $$
  select coalesce((
    select d.area from (
      select c.area,
        2 * 6371 * asin(least(1, sqrt(
          power(sin(radians((p_lat - c.lat)::float8) / 2), 2)
          + cos(radians(p_lat::float8)) * cos(radians(c.lat::float8)) * power(sin(radians((p_lng - c.lng)::float8) / 2), 2)))) as km,
        c.radius_km
      from bestie.area_centres c) d
    where d.km <= d.radius_km
    order by d.km, d.area
    limit 1), 'Dubai (other)')
$$;

-- ===== 4. Trusted slugs =====
-- Which activities may go in without Ren's one-by-one review. Meals are listed and off at launch (Khairul); turning
-- one on later is a switch.
create table bestie.trusted_slugs (
  slug text primary key references bestie.catalogue_items(slug),
  "on" boolean not null
);
insert into bestie.trusted_slugs (slug, "on") values
  ('yoga', true), ('reformer', true), ('hotclass', true), ('strength', true), ('swim', true),
  ('sauna', true), ('soundbath', true), ('massage', true), ('spaday', true),
  ('bowl', false), ('brunch', false), ('lunch', false), ('juice', false);

-- ===== 5. Locks =====
-- Locked: service_role only, RLS on and forced, no policy for authenticated.
revoke all on bestie.catalogue_intake, bestie.area_centres, bestie.trusted_slugs from public, anon, authenticated;
grant all on bestie.catalogue_intake, bestie.area_centres, bestie.trusted_slugs to service_role;
alter table bestie.catalogue_intake enable row level security;
alter table bestie.catalogue_intake force row level security;
alter table bestie.area_centres enable row level security;
alter table bestie.area_centres force row level security;
alter table bestie.trusted_slugs enable row level security;
alter table bestie.trusted_slugs force row level security;
revoke execute on function bestie.area_for(numeric, numeric) from public, anon, authenticated;
grant execute on function bestie.area_for(numeric, numeric) to service_role;
