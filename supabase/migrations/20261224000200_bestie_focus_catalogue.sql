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

  -- Ren's Meet line: a coffee with a friend, not a Meet up.
  update bestie.daily_lines set body = $l$Connection counts. Message a friend, or plan a coffee together. ✨$l$
    where body = $l$Connection counts. Message a friend, or join a Meet up. ✨$l$;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'focus catalogue: expected 1 Meet line, found %', n; end if;
end $focus$;

-- ===== 4. Fourteen free Moves and Meets =====
-- Generated from IDEAS_SEED in supabase/functions/server/catalogueSeed.ts (a test checks it).
insert into bestie.catalogue_items
  (slug, title, pillars, kind, cost_aed, duration_min, energy_fit, goals, is_outdoor, is_light, is_fallback)
values
  ('waterstroll', 'Slow stroll by the water', '{move}'::bestie.pillar[], 'gentle', 0, 20, '{low,steady,high}'::bestie.energy[], '{unwind,recharge}'::bestie.goal[], true, false, false),
  ('mallwalk', 'Easy walk around a mall', '{move}'::bestie.pillar[], 'gentle', 0, 20, '{low,steady,high}'::bestie.energy[], '{recharge,unwind}'::bestie.goal[], false, false, false),
  ('restyoga', 'Restorative yoga on the floor', '{move}'::bestie.pillar[], 'gentle', 0, 15, '{low,steady,high}'::bestie.energy[], '{unwind,recharge}'::bestie.goal[], false, false, false),
  ('taichi', 'Beginner tai chi', '{move}'::bestie.pillar[], 'gentle', 0, 10, '{low,steady,high}'::bestie.energy[], '{unwind,focus}'::bestie.goal[], false, false, false),
  ('indoorwalk', 'Walk indoors to a podcast', '{move}'::bestie.pillar[], 'gentle', 0, 10, '{low,steady,high}'::bestie.energy[], '{recharge,focus}'::bestie.goal[], false, false, false),
  ('bedstretch', 'Slow stretches in bed', '{move}'::bestie.pillar[], 'gentle', 0, 10, '{low,steady,high}'::bestie.energy[], '{unwind,recharge}'::bestie.goal[], false, false, false),
  ('deskstretch', 'Loosen up at your desk', '{move}'::bestie.pillar[], 'gentle', 0, 10, '{low,steady,high}'::bestie.energy[], '{focus,recharge}'::bestie.goal[], false, false, false),
  ('sunsetfriend', 'Catch the sunset with a friend', '{meet_up}'::bestie.pillar[], 'meetup', 0, 30, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], true, false, false),
  ('galleryfriend', 'Visit a gallery with a friend', '{meet_up}'::bestie.pillar[], 'meetup', 0, 45, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false),
  ('gamesfriend', 'Board games with a friend', '{meet_up}'::bestie.pillar[], 'meetup', 0, 45, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false),
  ('sidebyside', 'Get things done side by side with a friend', '{meet_up}'::bestie.pillar[], 'meetup', 0, 45, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false),
  ('swapfriend', 'Swap books or clothes with a friend', '{meet_up}'::bestie.pillar[], 'meetup', 0, 45, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false),
  ('watchfriend', 'Watch an episode with a friend, at the same time', '{meet_up}'::bestie.pillar[], 'meetup', 0, 30, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false),
  ('onlinegame', 'Play a quick online game with friends', '{meet_up}'::bestie.pillar[], 'meetup', 0, 20, '{low,steady,high}'::bestie.energy[], '{connect}'::bestie.goal[], false, false, false);
update bestie.catalogue_items set needs_place = true where slug in ('waterstroll', 'sunsetfriend', 'galleryfriend');

-- ===== 5. Four free places (checked 2026-12-25; evidence in the catalogue ideas check) =====
-- The canal's and The Viewing Point's map points are from their own evidence pages; the other two are from OpenStreetMap.
insert into bestie.places (source, source_id, name, lat, lng, area, status, approved_at)
values
  ('manual', 'free:dubai-water-canal', 'Dubai Water Canal Boardwalk', 25.186, 55.2543, 'Business Bay', 'approved', now()),
  ('manual', 'free:the-viewing-point', 'The Viewing Point', 25.20579, 55.340935, 'Dubai Creek Harbour', 'approved', now()),
  ('manual', 'free:dubai-marina-walk', 'Dubai Marina Walk', 25.069964, 55.129339, 'Dubai Marina', 'approved', now()),
  ('manual', 'free:alserkal-avenue', 'Alserkal Avenue', 25.141868, 55.225578, 'Al Quoz', 'approved', now());

insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, evidence_url, status, price_checked_at)
select p.id, c.id, 0, 0, v.evidence_url, 'approved', now()
from (values
  ('free:dubai-water-canal', 'waterstroll', 'https://www.emirates.com/us/english/dubai-experience/activities/2991/dubai-water-canal-boardwalk/'),
  ('free:dubai-water-canal', 'sunsetfriend', 'https://www.emirates.com/us/english/dubai-experience/activities/2991/dubai-water-canal-boardwalk/'),
  ('free:the-viewing-point', 'waterstroll', 'https://www.visitdubai.com/en/places-to-visit/the-viewing-point'),
  ('free:the-viewing-point', 'sunsetfriend', 'https://www.visitdubai.com/en/places-to-visit/the-viewing-point'),
  ('free:dubai-marina-walk', 'waterstroll', 'https://www.visitdubai.com/en/places-to-visit/marina-walk'),
  ('free:dubai-marina-walk', 'sunsetfriend', 'https://www.visitdubai.com/en/places-to-visit/marina-walk'),
  ('free:alserkal-avenue', 'galleryfriend', 'https://alserkal.online/words/contemporary-art-in-dubai-at-alserkal-avenue/')
) v(source_id, slug, evidence_url)
join bestie.places p on p.source = 'manual' and p.source_id = v.source_id
join bestie.catalogue_items c on c.slug = v.slug;

do $ideas$
declare n int;
begin
  select count(*) into n from bestie.place_activities a join bestie.places p on p.id = a.place_id where p.source_id like 'free:%';
  if n <> 7 then raise exception 'focus catalogue: expected 7 free place activities, found %', n; end if;
end $ideas$;

-- ===== 6. Six more Meet lines =====
-- Generated from MEET_LINES in supabase/functions/server/linesSeed.ts (a test checks it).
insert into bestie.daily_lines (body, author, goal, pillar, energy, moment) values
  ($l$What if you asked a friend for coffee this week?$l$, 'bestie', null, 'meet_up', null, 'any'),
  ($l$Who makes you laugh? Send them a message today.$l$, 'bestie', null, 'meet_up', null, 'any'),
  ($l$Thinking of someone? Let them know. A short voice note is plenty.$l$, 'bestie', null, 'meet_up', null, 'any'),
  ($l$Call someone you love today, even if it's only for five minutes.$l$, 'bestie', null, 'meet_up', null, 'any'),
  ($l$Going for a walk? Ask a friend to come along. 🌸$l$, 'bestie', null, 'meet_up', null, 'any'),
  ($l$An hour with a friend is a good plan. Which day suits you both?$l$, 'bestie', null, 'meet_up', null, 'any')
on conflict (body) do nothing;
