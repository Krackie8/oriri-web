-- Focus and Status (spec 2026-12-24): the Catalogue half. This reaches live Members the moment it runs, so it is
-- applied after the new server and web app. Undo: docs/rollback/2026-12-24-focus-catalogue.sql.

set local lock_timeout = '5s';

-- ===== 1. Seven new activities =====
-- Generated from FOCUS_SEED in supabase/functions/server/catalogueSeed.ts (a test checks it).
insert into bestie.catalogue_items
  (slug, title, pillars, kind, cost_aed, duration_min, energy_fit, goals, is_outdoor, is_light, is_fallback)
values
  ('coffeefriend', 'Coffee with a friend', '{meet_up}'::bestie.pillar[], 'meetup', 40, 45, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false),
  ('colleaguelunch', 'Lunch with a colleague', '{meal,meet_up}'::bestie.pillar[], 'meal', 75, 45, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false),
  ('lovedonesdinner', 'Dinner with your loved ones, phones away', '{meal,meet_up}'::bestie.pillar[], 'meal', 0, 60, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false),
  ('callfamily', 'Call someone in your family', '{meet_up}'::bestie.pillar[], 'reach_out', 0, 10, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, true, false),
  ('parkfriend', 'Walk in the park with a friend', '{move,meet_up}'::bestie.pillar[], 'gentle', 0, 30, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], true, false, false),
  ('parkwalk', 'Walk or jog in a park near you', '{move}'::bestie.pillar[], 'gentle', 0, 30, '{low,steady,high}'::bestie.energy[], '{recharge,unwind}'::bestie.goal[], true, false, false),
  ('outdoorgym', 'Outdoor gym session', '{move}'::bestie.pillar[], 'workout', 0, 30, '{steady,high}'::bestie.energy[], '{focus,glow}'::bestie.goal[], true, false, false);
update bestie.catalogue_items set needs_place = true where slug in ('coffeefriend', 'colleaguelunch', 'parkfriend', 'parkwalk', 'outdoorgym');
update bestie.catalogue_items set intensity = 2 where slug in ('outdoorgym');

-- ===== 2. Four free parks (checked 2026-12-24; evidence in the catalogue additions spec) =====
-- Map points are from OpenStreetMap.
insert into bestie.places (source, source_id, name, lat, lng, area, status, approved_at)
values
  ('manual', 'osm:jlt-park', 'JLT Park', 25.074851, 55.146309, 'Jumeirah Lake Towers (JLT)', 'approved', now()),
  ('manual', 'osm:al-barsha-pond-park', 'Al Barsha Pond Park', 25.101252, 55.202823, 'Al Barsha', 'approved', now()),
  ('manual', 'osm:dubai-hills-park', 'Dubai Hills Park', 25.106318, 55.243539, 'Dubai Hills Estate', 'approved', now()),
  ('manual', 'osm:al-sufouh-park', 'Al Sufouh Park', 25.113248, 55.172029, 'Al Sufouh', 'approved', now());

insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, evidence_url, status, price_checked_at)
select p.id, c.id, 0, 0, v.evidence_url, 'approved', now()
from (values
  ('osm:jlt-park', 'parkwalk', 'https://jlt.ae/blog/your-guide-to-jlt-park'),
  ('osm:jlt-park', 'parkfriend', 'https://jlt.ae/blog/your-guide-to-jlt-park'),
  ('osm:jlt-park', 'outdoorgym', 'https://jlt.ae/blog/your-guide-to-jlt-park'),
  ('osm:al-barsha-pond-park', 'parkwalk', 'https://gulfnews.com/lifestyle/park-season-is-here-dubais-outdoor-parks-for-kids-area-by-area-with-entry-prices-1.500699977'),
  ('osm:al-barsha-pond-park', 'parkfriend', 'https://gulfnews.com/lifestyle/park-season-is-here-dubais-outdoor-parks-for-kids-area-by-area-with-entry-prices-1.500699977'),
  ('osm:al-barsha-pond-park', 'outdoorgym', 'https://www.propertyfinder.ae/blog/al-barsha-pond-park/'),
  ('osm:dubai-hills-park', 'parkwalk', 'https://gulfnews.com/lifestyle/park-season-is-here-dubais-outdoor-parks-for-kids-area-by-area-with-entry-prices-1.500699977'),
  ('osm:dubai-hills-park', 'parkfriend', 'https://gulfnews.com/lifestyle/park-season-is-here-dubais-outdoor-parks-for-kids-area-by-area-with-entry-prices-1.500699977'),
  ('osm:al-sufouh-park', 'parkwalk', 'https://gulfnews.com/lifestyle/park-season-is-here-dubais-outdoor-parks-for-kids-area-by-area-with-entry-prices-1.500699977'),
  ('osm:al-sufouh-park', 'parkfriend', 'https://gulfnews.com/lifestyle/park-season-is-here-dubais-outdoor-parks-for-kids-area-by-area-with-entry-prices-1.500699977')
) v(source_id, slug, evidence_url)
join bestie.places p on p.source = 'manual' and p.source_id = v.source_id
join bestie.catalogue_items c on c.slug = v.slug;

-- ===== 3. Pillar moves (ME_TIME_MOVES and REPILLARED) and the daily lines =====
-- Aborts (and changes nothing) unless every row is found.
do $focus$
declare n int;
begin
  select count(*) into n from bestie.place_activities a join bestie.places p on p.id = a.place_id where p.source_id like 'osm:%';
  if n <> 10 then raise exception 'focus catalogue: expected 10 park activities, found %', n; end if;

  update bestie.catalogue_items set pillars = '{mindset}'::bestie.pillar[], updated_at = now() where slug in ('massage', 'sauna', 'soundbath', 'spaday');
  get diagnostics n = row_count;
  if n <> 4 then raise exception 'focus catalogue: expected 4 Me Time items, found %', n; end if;

  update bestie.catalogue_items set pillars = '{meet_up}'::bestie.pillar[], updated_at = now() where slug = 'listentogether';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'focus catalogue: expected 1 listentogether item, found %', n; end if;

  -- Goals are no longer asked, so a line tagged with one would never show: the tag goes.
  update bestie.daily_lines set goal = null where goal is not null;

  -- DEC-052 had reworded "Message a Stepsister, or join a Meet up" to name a friend; the line is now switched off.
  update bestie.daily_lines set is_active = false
    where body = $l$Connection counts. Message a friend, or join a Meet up. ✨$l$ and is_active;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'focus catalogue: expected 1 live "join a Meet up" line, found %', n; end if;
end $focus$;
