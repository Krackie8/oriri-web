-- Neutral venue shortlist (spec 2026-12-22), task 1: price freshness, the Suggestion snapshot, taps, "Where did you go?".
\set ON_ERROR_STOP on
set client_min_messages = warning;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAIL: %', what; end if;
  raise notice 'ok - %', what;
end $$;
create or replace function pg_temp.raises(stmt text, state text, what text) returns void language plpgsql as $$
begin
  begin execute stmt;
  exception when others then
    if sqlstate <> state then raise exception 'FAIL: % (wanted %, got %: %)', what, state, sqlstate, sqlerrm; end if;
    raise notice 'ok - % (%)', what, sqlerrm; return;
  end;
  raise exception 'FAIL: % (statement succeeded: %)', what, stmt;
end $$;
set client_min_messages = notice;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000d1a01', 'vs1@example.test');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000d1a02', 'vs2@example.test');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000d1a03', 'vs3@example.test');

set role service_role;

-- ===== columns =====
select pg_temp.check((select count(*) = 4 from information_schema.columns where table_schema = 'bestie' and table_name = 'suggestions'
  and column_name in ('cost_aed', 'activity_min', 'travel_min', 'place_scope')), 'the four snapshot columns exist on suggestions');
select pg_temp.check((select count(*) = 4 from information_schema.columns where table_schema = 'bestie' and table_name = 'suggestions'
  and column_name in ('cost_aed', 'activity_min', 'travel_min', 'place_scope') and is_nullable = 'YES'), 'and are all nullable');
select pg_temp.check((select count(*) = 1 from information_schema.columns where table_schema = 'bestie' and table_name = 'place_activities'
  and column_name = 'price_checked_at'), 'place_activities.price_checked_at exists');
select pg_temp.check((select count(*) = 2 from information_schema.columns where table_schema = 'bestie' and table_name = 'completions'
  and column_name in ('went_place_id', 'went_elsewhere')), 'completions has went_place_id and went_elsewhere');

-- ===== fixtures =====
insert into bestie.members (id, home_area, adult_confirmed_at) values ('00000000-0000-0000-0000-0000000d1a01', 'Dubai Marina', now());
insert into bestie.places (id, source, source_id, name, lat, lng, status, area) values
  ('00000000-0000-0000-0000-0000000d1e01', 'google', 'vs-p1', 'Shortlist Studio', 25.08, 55.14, 'approved', 'Dubai Marina'),
  ('00000000-0000-0000-0000-0000000d1e02', 'google', 'vs-p2', 'Other Studio', 25.09, 55.15, 'approved', 'Dubai Marina');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, status, updated_at)
  select '00000000-0000-0000-0000-0000000d1e01', id, 80, 120, 60, 'approved', now() - interval '70 days' from bestie.catalogue_items where slug = 'yoga';
-- The migration's backfill (earlier suites leave approved rows with no price_checked_at, so the statement is replayed on the fixture):
-- a row with a price takes its updated_at, and it does not move.
update bestie.place_activities set price_checked_at = updated_at where price_max_aed is not null and place_id = '00000000-0000-0000-0000-0000000d1e01';
select pg_temp.check((select price_checked_at = updated_at and price_checked_at < now() - interval '69 days' from bestie.place_activities
  where place_id = '00000000-0000-0000-0000-0000000d1e01'), 'the backfill gives a row its updated_at as price_checked_at');

-- ===== place_taps is locked =====
select pg_temp.check(not has_table_privilege('anon', 'bestie.place_taps', 'select') and not has_table_privilege('authenticated', 'bestie.place_taps', 'select'),
  'anon and authenticated have no select on place_taps');
select pg_temp.check(has_table_privilege('service_role', 'bestie.place_taps', 'select, insert'), 'service_role can use place_taps');
select pg_temp.check((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'bestie.place_taps'::regclass), 'RLS is enabled and forced on place_taps');
set role anon;
select pg_temp.raises($q$select * from bestie.place_taps$q$, '42501', 'anon cannot select place_taps');
set role authenticated;
select pg_temp.raises($q$select * from bestie.place_taps$q$, '42501', 'authenticated cannot select place_taps');
set role service_role;

-- ===== taps: cascade, set null =====
insert into bestie.check_ins (id, member_id, energy, time_min, budget_aed, goal, city, area)
  values ('00000000-0000-0000-0000-0000000d1c01', '00000000-0000-0000-0000-0000000d1a01', 'steady', 90, 200, 'glow', 'dubai', 'Dubai Marina');
insert into bestie.day_plans (id, member_id, check_in_id, plan_date) values ('00000000-0000-0000-0000-0000000d1d01', '00000000-0000-0000-0000-0000000d1a01',
  '00000000-0000-0000-0000-0000000d1c01', '2026-12-22');
insert into bestie.suggestions (id, member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, reason, engine_version,
                                cost_aed, activity_min, travel_min, place_scope, places_shown)
  select '00000000-0000-0000-0000-0000000d1b01', '00000000-0000-0000-0000-0000000d1a01', '00000000-0000-0000-0000-0000000d1d01',
         '00000000-0000-0000-0000-0000000d1c01', id, pillars[1], 'because', 'bestie-10', 80, 60, 20, 'nearby', array['00000000-0000-0000-0000-0000000d1e01'::uuid]
  from bestie.catalogue_items where slug = 'yoga';
select pg_temp.raises($q$update bestie.suggestions set place_scope = 'far' where id = '00000000-0000-0000-0000-0000000d1b01'$q$, '23514',
  'a place_scope other than nearby or none is refused');
insert into bestie.place_taps (suggestion_id, member_id, place_id) values
  ('00000000-0000-0000-0000-0000000d1b01', '00000000-0000-0000-0000-0000000d1a01', '00000000-0000-0000-0000-0000000d1e01'),
  ('00000000-0000-0000-0000-0000000d1b01', '00000000-0000-0000-0000-0000000d1a01', null);
select pg_temp.check((select count(*) = 2 and bool_and(tapped_at is not null) from bestie.place_taps), 'a tap on a venue and a tap with no venue are stored, stamped');
delete from bestie.members where id = '00000000-0000-0000-0000-0000000d1a01';
select pg_temp.check((select count(*) = 2 and bool_and(member_id is null) from bestie.place_taps), 'deleting the Member nulls member_id on taps and keeps them');
delete from bestie.places where id = '00000000-0000-0000-0000-0000000d1e02';
insert into bestie.place_taps (suggestion_id, place_id) values ('00000000-0000-0000-0000-0000000d1b01', '00000000-0000-0000-0000-0000000d1e01');
delete from bestie.places where id = '00000000-0000-0000-0000-0000000d1e01';
select pg_temp.check((select count(*) = 3 and bool_and(place_id is null) from bestie.place_taps), 'deleting a place nulls place_id on taps');
-- (the Suggestion was left with member_id null by the Member delete; delete the Suggestion to see the cascade)
delete from bestie.suggestions where id = '00000000-0000-0000-0000-0000000d1b01';
select pg_temp.check((select count(*) = 0 from bestie.place_taps), 'deleting the Suggestion deletes its taps');

-- ===== completions: went_elsewhere never comes with a place =====
insert into bestie.members (id, home_area, adult_confirmed_at) values ('00000000-0000-0000-0000-0000000d1a02', 'Dubai Marina', now());
insert into bestie.places (id, source, source_id, name, lat, lng, status, area)
  values ('00000000-0000-0000-0000-0000000d1e03', 'google', 'vs-p3', 'Went Studio', 25.08, 55.14, 'approved', 'Dubai Marina');
insert into bestie.check_ins (id, member_id, energy, time_min, budget_aed, goal, city, area)
  values ('00000000-0000-0000-0000-0000000d1c02', '00000000-0000-0000-0000-0000000d1a02', 'steady', 90, 200, 'glow', 'dubai', 'Dubai Marina');
insert into bestie.day_plans (id, member_id, check_in_id, plan_date) values ('00000000-0000-0000-0000-0000000d1d02', '00000000-0000-0000-0000-0000000d1a02',
  '00000000-0000-0000-0000-0000000d1c02', '2026-12-22');
insert into bestie.suggestions (id, member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, reason, engine_version)
  select '00000000-0000-0000-0000-0000000d1b02', '00000000-0000-0000-0000-0000000d1a02', '00000000-0000-0000-0000-0000000d1d02',
         '00000000-0000-0000-0000-0000000d1c02', id, pillars[1], 'because', 'bestie-10' from bestie.catalogue_items where slug = 'yoga';
select pg_temp.raises($q$insert into bestie.completions (member_id, suggestion_id, proof_kind, went_place_id, went_elsewhere)
  values ('00000000-0000-0000-0000-0000000d1a02', '00000000-0000-0000-0000-0000000d1b02', 'tick', '00000000-0000-0000-0000-0000000d1e03', true)$q$,
  '23514', 'went_elsewhere with a went_place_id is refused');
insert into bestie.completions (id, member_id, suggestion_id, proof_kind, went_place_id)
  values ('00000000-0000-0000-0000-0000000d1f01', '00000000-0000-0000-0000-0000000d1a02', '00000000-0000-0000-0000-0000000d1b02', 'tick', '00000000-0000-0000-0000-0000000d1e03');
select pg_temp.check((select went_place_id is not null and not went_elsewhere from bestie.completions where id = '00000000-0000-0000-0000-0000000d1f01'),
  'a place she went to is stored and went_elsewhere defaults false');
delete from bestie.places where id = '00000000-0000-0000-0000-0000000d1e03';
select pg_temp.check((select went_place_id is null and not went_elsewhere from bestie.completions where id = '00000000-0000-0000-0000-0000000d1f01'),
  'deleting the place nulls went_place_id on the completion');
update bestie.completions set went_elsewhere = true where id = '00000000-0000-0000-0000-0000000d1f01';
select pg_temp.check((select went_elsewhere from bestie.completions where id = '00000000-0000-0000-0000-0000000d1f01'), 'somewhere else is stored');

-- ===== sweep_refresh_place moves price_checked_at, changed or not =====
insert into bestie.catalogue_runs (id, model) values ('00000000-0000-0000-0000-0000000d1c0a', 'test-model');
insert into bestie.places (id, source, source_id, name, lat, lng, status, area) values
  ('00000000-0000-0000-0000-0000000d1e04', 'google', 'vs-p4', 'Refresh Studio', 25.08, 55.14, 'approved', 'Dubai Marina');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, status, updated_at, price_checked_at)
  select '00000000-0000-0000-0000-0000000d1e04', id, 80, 120, 60, 'approved', now() - interval '70 days', now() - interval '70 days'
  from bestie.catalogue_items where slug = 'yoga';
create temp table before_ts as
  select updated_at, price_checked_at from bestie.place_activities where place_id = '00000000-0000-0000-0000-0000000d1e04';
grant select on before_ts to public;
select pg_temp.check((bestie.sweep_refresh_place(jsonb_build_object('runId', '00000000-0000-0000-0000-0000000d1c0a', 'placeId', '00000000-0000-0000-0000-0000000d1e04',
  'prices', jsonb_build_array(jsonb_build_object('slug', 'yoga', 'priceMinAed', 80, 'priceMaxAed', 120, 'durationMin', 60)))) ->> 'changed')::int = 0,
  'a confirmed unchanged price answers changed 0');
select pg_temp.check((select pa.price_checked_at > b.price_checked_at and pa.price_checked_at > now() - interval '1 minute' from bestie.place_activities pa, before_ts b
  where pa.place_id = '00000000-0000-0000-0000-0000000d1e04'), 'price_checked_at moves forward on an unchanged price');
select pg_temp.check((select pa.updated_at = b.updated_at from bestie.place_activities pa, before_ts b where pa.place_id = '00000000-0000-0000-0000-0000000d1e04'),
  'and updated_at is left alone');
-- an invalid price does not count as confirmed
update bestie.place_activities set price_checked_at = now() - interval '70 days' where place_id = '00000000-0000-0000-0000-0000000d1e04';
select bestie.sweep_refresh_place(jsonb_build_object('runId', '00000000-0000-0000-0000-0000000d1c0a', 'placeId', '00000000-0000-0000-0000-0000000d1e04',
  'prices', jsonb_build_array(jsonb_build_object('slug', 'yoga', 'priceMinAed', 200, 'priceMaxAed', 100))));
select pg_temp.check((select price_checked_at < now() - interval '69 days' from bestie.place_activities where place_id = '00000000-0000-0000-0000-0000000d1e04'),
  'an invalid price leaves price_checked_at alone');
-- a changed price moves both
select pg_temp.check((bestie.sweep_refresh_place(jsonb_build_object('runId', '00000000-0000-0000-0000-0000000d1c0a', 'placeId', '00000000-0000-0000-0000-0000000d1e04',
  'prices', jsonb_build_array(jsonb_build_object('slug', 'yoga', 'priceMinAed', 90, 'priceMaxAed', 130, 'durationMin', 60)))) ->> 'changed')::int = 2,
  'a changed price answers changed 2');
select pg_temp.check((select price_checked_at > now() - interval '1 minute' and price_min_aed = 90 from bestie.place_activities where place_id = '00000000-0000-0000-0000-0000000d1e04'),
  'and price_checked_at moves too');

-- ===== sweep_add_place stamps price_checked_at (trusted: approved; otherwise pending) =====
insert into bestie.catalogue_runs (id, model) values ('00000000-0000-0000-0000-0000000d1c0b', 'test-model');
create or replace function pg_temp.find_vs(p_place text, p_extra jsonb default '{}') returns jsonb language sql as $f$
  select jsonb_build_object('runId', '00000000-0000-0000-0000-0000000d1c0b', 'placeId', p_place, 'name', 'Find ' || p_place, 'area', 'Dubai Marina',
    'website', 'https://' || p_place || '.example.test/', 'sourceUrl', 'https://' || p_place || '.example.test/',
    'openingHours', jsonb_build_object('mon', '07-21'),
    'activities', jsonb_build_array(jsonb_build_object('slug', 'yoga', 'priceMinAed', 80, 'priceMaxAed', 120, 'durationMin', 60,
      'priceSource', 'https://' || p_place || '.example.test/prices'))) || p_extra
$f$;
select pg_temp.check(bestie.sweep_add_place(pg_temp.find_vs('vs-trusted', '{"trusted": true}')) = 'trusted', 'a trusted find is added');
select pg_temp.check((select pa.status = 'approved' and pa.price_checked_at > now() - interval '1 minute' from bestie.place_activities pa
  join bestie.places p on p.id = pa.place_id where p.source_id = 'vs-trusted'), 'a trusted find''s activity has price_checked_at set');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find_vs('vs-pending')) = 'added', 'a pending find is added');
select pg_temp.check((select pa.status = 'pending' and pa.price_checked_at > now() - interval '1 minute' from bestie.place_activities pa
  join bestie.places p on p.id = pa.place_id where p.source_id = 'vs-pending'), 'a pending find''s activity has price_checked_at set');

-- ===== Admin approval stamps price_checked_at; a rejection does not =====
-- The price is unconfirmed until Ren checks it (a find from the door has no position yet; Ren's approval needs one).
update bestie.places set lat = 25.08, lng = 55.14 where source_id = 'vs-pending';
update bestie.place_activities set price_checked_at = null
  where place_id = (select id from bestie.places where source_id = 'vs-pending');
select pg_temp.check(bestie.decide_place('00000000-0000-0000-0000-0000000d1a03', (select id from bestie.places where source_id = 'vs-pending'),
  'approved', null, null, (select jsonb_agg(jsonb_build_object('catalogue_item_id', id, 'approve', true)) from bestie.catalogue_items where slug = 'yoga'), null) = 'decided',
  'Ren approves a pending place');
select pg_temp.check((select pa.status = 'approved' and pa.price_checked_at > now() - interval '1 minute' from bestie.place_activities pa
  join bestie.places p on p.id = pa.place_id where p.source_id = 'vs-pending'), 'approving a place sets price_checked_at on its approved activity');
-- A new activity at an approved place: approve (with an edit) stamps, reject does not.
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, status)
  select (select id from bestie.places where source_id = 'vs-trusted'), id, 100, 150, 50, 'pending' from bestie.catalogue_items where slug = 'reformer';
select pg_temp.check(bestie.decide_place_activity('00000000-0000-0000-0000-0000000d1a03', (select id from bestie.places where source_id = 'vs-trusted'),
  (select id from bestie.catalogue_items where slug = 'reformer'), 'edited_approved', null, null, '{"price_min_aed": 110}') = 'decided',
  'Ren edits and approves a new activity');
select pg_temp.check((select pa.status = 'approved' and pa.price_min_aed = 110 and pa.price_checked_at > now() - interval '1 minute' from bestie.place_activities pa
  join bestie.places p on p.id = pa.place_id join bestie.catalogue_items i on i.id = pa.catalogue_item_id where p.source_id = 'vs-trusted' and i.slug = 'reformer'),
  'edit-then-approve sets price_checked_at');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, status)
  select (select id from bestie.places where source_id = 'vs-trusted'), id, 100, 150, 50, 'pending' from bestie.catalogue_items where slug = 'sauna';
select pg_temp.check(bestie.decide_place_activity('00000000-0000-0000-0000-0000000d1a03', (select id from bestie.places where source_id = 'vs-trusted'),
  (select id from bestie.catalogue_items where slug = 'sauna'), 'rejected', 'not_a_fit', null, null) = 'decided', 'Ren rejects an activity');
select pg_temp.check((select pa.status = 'rejected' and pa.price_checked_at is null from bestie.place_activities pa
  join bestie.places p on p.id = pa.place_id join bestie.catalogue_items i on i.id = pa.catalogue_item_id where p.source_id = 'vs-trusted' and i.slug = 'sauna'),
  'a rejection leaves price_checked_at null');

select pg_temp.check(not has_function_privilege('anon', 'bestie.sweep_refresh_place(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'bestie.sweep_refresh_place(jsonb)', 'execute'), 'sweep_refresh_place stays locked to service_role');

-- ===== recordPlaceTap / setWent: the exact statements postgresBestieStore runs (index.tsx) refuse what was not shown =====
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000d2a01', 'vs4@example.test'), ('00000000-0000-0000-0000-0000000d2a02', 'vs5@example.test');
set role service_role;
insert into bestie.members (id, home_area, adult_confirmed_at) values
  ('00000000-0000-0000-0000-0000000d2a01', 'Dubai Marina', now()), ('00000000-0000-0000-0000-0000000d2a02', 'Dubai Marina', now());
insert into bestie.places (id, source, source_id, name, lat, lng, status, area) values
  ('00000000-0000-0000-0000-0000000d2e01', 'google', 'vt-p1', 'Tap Studio', 25.08, 55.14, 'approved', 'Dubai Marina'),
  ('00000000-0000-0000-0000-0000000d2e02', 'google', 'vt-p2', 'Not Shown Studio', 25.09, 55.15, 'approved', 'Dubai Marina');
insert into bestie.check_ins (id, member_id, energy, time_min, budget_aed, goal, city, area) values
  ('00000000-0000-0000-0000-0000000d2c01', '00000000-0000-0000-0000-0000000d2a01', 'steady', 90, 200, 'glow', 'dubai', 'Dubai Marina'),
  ('00000000-0000-0000-0000-0000000d2c02', '00000000-0000-0000-0000-0000000d2a02', 'steady', 90, 200, 'glow', 'dubai', 'Dubai Marina');
insert into bestie.day_plans (id, member_id, check_in_id, plan_date) values
  ('00000000-0000-0000-0000-0000000d2d01', '00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2c01', '2026-12-22'),
  ('00000000-0000-0000-0000-0000000d2d02', '00000000-0000-0000-0000-0000000d2a02', '00000000-0000-0000-0000-0000000d2c02', '2026-12-22');
insert into bestie.suggestions (id, member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, reason, engine_version, place_scope, places_shown)
  select s.sid::uuid, s.mid::uuid, s.pid::uuid, s.cid::uuid, i.id, i.pillars[1], 'because', 'bestie-10', s.scope, s.shown
  from bestie.catalogue_items i, (values
    ('00000000-0000-0000-0000-0000000d2b01', '00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2d01', '00000000-0000-0000-0000-0000000d2c01',
     'nearby', array['00000000-0000-0000-0000-0000000d2e01'::uuid]),
    ('00000000-0000-0000-0000-0000000d2b02', '00000000-0000-0000-0000-0000000d2a02', '00000000-0000-0000-0000-0000000d2d02', '00000000-0000-0000-0000-0000000d2c02',
     'nearby', array['00000000-0000-0000-0000-0000000d2e02'::uuid])
  ) as s(sid, mid, pid, cid, scope, shown) where i.slug = 'yoga';
insert into bestie.suggestions (id, member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, reason, engine_version)
  select '00000000-0000-0000-0000-0000000d2b03', '00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2d01',
         '00000000-0000-0000-0000-0000000d2c01', id, pillars[1], 'because', 'bestie-9' from bestie.catalogue_items where slug = 'walk';

-- Each insert below is the statement of recordPlaceTap with its three parameters filled in.
create or replace function pg_temp.tap(mid text, sid text, pid text) returns int language plpgsql as $f$
declare n int;
begin
  with ins as (
    insert into bestie.place_taps (suggestion_id, member_id, place_id, tapped_at)
    select s.id, s.member_id, pid::uuid, now()
    from bestie.suggestions s
    where s.id = sid::uuid and s.member_id = mid::uuid
      and (case when pid::uuid is null then s.place_scope is not null else pid::uuid = any(coalesce(s.places_shown, '{}')) end)
    returning id)
  select count(*) into n from ins;
  return n;
end $f$;
select pg_temp.check(pg_temp.tap('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2b01', '00000000-0000-0000-0000-0000000d2e01') = 1,
  'recordPlaceTap saves a venue in places_shown');
select pg_temp.check(pg_temp.tap('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2b01', '00000000-0000-0000-0000-0000000d2e02') = 0,
  'recordPlaceTap refuses a place outside places_shown');
select pg_temp.check(pg_temp.tap('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2b02', '00000000-0000-0000-0000-0000000d2e02') = 0,
  'recordPlaceTap refuses her friend''s Suggestion, even with its own shown place');
select pg_temp.check(pg_temp.tap('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2b01', null) = 1,
  'recordPlaceTap saves the search link for a place Suggestion');
select pg_temp.check(pg_temp.tap('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2b03', null) = 0,
  'recordPlaceTap refuses the search link on a Suggestion with no place scope');
select pg_temp.check((select count(*) = 2 from bestie.place_taps where suggestion_id = '00000000-0000-0000-0000-0000000d2b01'), 'only the two good taps were written');

-- setWent: the statement of postgresBestieStore.setWent, on a live Completion; undone ones and other Members' take nothing.
insert into bestie.completions (id, member_id, suggestion_id, proof_kind) values
  ('00000000-0000-0000-0000-0000000d2f01', '00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2b01', 'tick');
create or replace function pg_temp.went(mid text, cid text, pid text, elsewhere boolean) returns int language plpgsql as $f$
declare n int;
begin
  with up as (
    update bestie.completions c set went_place_id = pid::uuid, went_elsewhere = elsewhere
    from bestie.suggestions s
    where c.id = cid::uuid and c.member_id = mid::uuid and c.undone_at is null and s.id = c.suggestion_id
      and (pid::uuid is null or pid::uuid = any(coalesce(s.places_shown, '{}')))
    returning c.id)
  select count(*) into n from up;
  return n;
end $f$;
select pg_temp.check(pg_temp.went('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2f01', '00000000-0000-0000-0000-0000000d2e02', false) = 0, 'setWent refuses a place that was not shown and writes nothing (returns 0)');
select pg_temp.check((select went_place_id is null from bestie.completions where id = '00000000-0000-0000-0000-0000000d2f01'), 'setWent refuses a place that was not shown and writes nothing');
select pg_temp.check(pg_temp.went('00000000-0000-0000-0000-0000000d2a02', '00000000-0000-0000-0000-0000000d2f01', '00000000-0000-0000-0000-0000000d2e01', false) = 0,
  'setWent refuses another Member''s Completion');
select pg_temp.check(pg_temp.went('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2f01', '00000000-0000-0000-0000-0000000d2e01', false) = 1, 'setWent saves a shown place (returns 1)');
select pg_temp.check((select went_place_id = '00000000-0000-0000-0000-0000000d2e01' and not went_elsewhere from bestie.completions where id = '00000000-0000-0000-0000-0000000d2f01'),
  'setWent saves a shown place');
select pg_temp.check(pg_temp.went('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2f01', null, true) = 1, 'setWent saves somewhere else and drops the place (returns 1)');
select pg_temp.check((select went_place_id is null and went_elsewhere from bestie.completions where id = '00000000-0000-0000-0000-0000000d2f01'), 'setWent saves somewhere else and drops the place');
select pg_temp.check(pg_temp.went('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2f01', null, false) = 1, 'setWent clears both (returns 1)');
select pg_temp.check((select went_place_id is null and not went_elsewhere from bestie.completions where id = '00000000-0000-0000-0000-0000000d2f01'), 'setWent clears both');
update bestie.completions set undone_at = now() where id = '00000000-0000-0000-0000-0000000d2f01';
select pg_temp.check(pg_temp.went('00000000-0000-0000-0000-0000000d2a01', '00000000-0000-0000-0000-0000000d2f01', null, true) = 0, 'setWent leaves an undone Completion alone');

do $$ begin raise notice 'VENUE SHORTLIST TESTS PASSED'; end $$;
