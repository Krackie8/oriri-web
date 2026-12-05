-- Growing the Catalogue (spec 2026-12-05), task 1: intake queue, area centres, trusted-slug switches, source columns.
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

set role service_role;

-- ===== area_for =====
select pg_temp.check(bestie.area_for(25.08, 55.14) = 'Dubai Marina', 'a point on the Marina centre is Dubai Marina');
select pg_temp.check(bestie.area_for(24.0, 54.0) = 'Dubai (other)', 'a point far from every centre is Dubai (other)');
select pg_temp.check((select count(*) = 35 from bestie.area_centres), 'every area centre is seeded (35)');
select pg_temp.check((select radius_km = 3 from bestie.area_centres where area = 'Deira'), 'the radius defaults to 3 km');

-- ===== the intake queue =====
select pg_temp.raises($q$insert into bestie.catalogue_intake (route, priority, name) values ('overture', 3, 'No Id Studio')$q$,
  '23514', 'an overture intake row without overture_id, website, lat and lng is refused');
insert into bestie.catalogue_intake (route, priority, name, website, lat, lng, overture_id, overture_category, overture_confidence)
  values ('overture', 3, 'Marina Yoga', 'https://example.test/marina-yoga', 25.08, 55.14, 'ov-1', 'yoga_studio', 0.85);
select pg_temp.check((select state = 'queued' and tries = 0 from bestie.catalogue_intake where overture_id = 'ov-1'), 'a new row is queued with no tries');
select pg_temp.raises($q$insert into bestie.catalogue_intake (route, priority, name, website, lat, lng, overture_id)
  values ('overture', 3, 'Twin', 'https://example.test/twin', 25.08, 55.14, 'ov-1')$q$, '23505', 'a second row with the same overture_id is refused');
select pg_temp.raises($q$insert into bestie.catalogue_intake (route, priority, name, website) values ('ren', 1, 'Ren Link', 'http://example.test/a')$q$,
  '23514', 'a website must be https');
select pg_temp.raises($q$insert into bestie.catalogue_intake (route, priority, name) values ('google', 1, 'Bad Route')$q$,
  '23514', 'an unknown route is refused');
select pg_temp.raises($q$insert into bestie.catalogue_intake (route, priority, name, state) values ('ren', 1, 'Bad State', 'lost')$q$,
  '23514', 'an unknown state is refused');
select pg_temp.raises($q$insert into bestie.catalogue_intake (route, priority, name, note) values ('member', 2, 'Long Note', repeat('x', 281))$q$,
  '23514', 'a note over 280 characters is refused');
insert into bestie.catalogue_intake (route, priority, name, website) values ('ren', 1, 'Ren Link', 'https://example.test/ren');
select pg_temp.check((select count(*) = 1 from information_schema.columns where table_schema = 'bestie' and table_name = 'catalogue_intake'
  and column_name = 'place_id'), 'the intake row has a place_id column');

-- ===== places: overture source and id =====
insert into bestie.places (source, source_id, name, lat, lng, status, overture_id)
  values ('overture', 'ov-place-1', 'Overture Studio', 25.08, 55.14, 'pending', 'ov-place-1');
select pg_temp.check((select source = 'overture' from bestie.places where source_id = 'ov-place-1'), 'a place with source overture inserts');
select pg_temp.raises($q$insert into bestie.places (source, source_id, name, status, overture_id) values ('manual', 'ov-dup', 'Dup', 'pending', 'ov-place-1')$q$,
  '23505', 'a second place with the same overture_id is refused');
select pg_temp.raises($q$insert into bestie.places (source, source_id, name, status) values ('osm', 'x', 'Bad Source', 'pending')$q$,
  '23514', 'an unknown place source is still refused');

-- ===== trusted slugs =====
select pg_temp.check((select count(*) = 9 from bestie.trusted_slugs where "on"), 'nine slugs are trusted at launch');
select pg_temp.check(not exists (select 1 from bestie.trusted_slugs where "on" and slug in ('bowl', 'brunch', 'lunch', 'juice')), 'no trusted slug is a meal slug');
select pg_temp.check((select count(*) = 4 from bestie.trusted_slugs where not "on" and slug in ('bowl', 'brunch', 'lunch', 'juice')), 'the four meal slugs are listed and off');

-- ===== locks =====
select pg_temp.check((select bool_and(relrowsecurity and relforcerowsecurity) from pg_class
  where oid in ('bestie.catalogue_intake'::regclass, 'bestie.area_centres'::regclass, 'bestie.trusted_slugs'::regclass)), 'RLS is enabled and forced on all three tables');
select pg_temp.check(not exists (select 1 from pg_policies where schemaname = 'bestie' and tablename in ('catalogue_intake', 'area_centres', 'trusted_slugs')), 'and none has a policy');
select pg_temp.check(not has_table_privilege('anon', 'bestie.catalogue_intake', 'select') and not has_table_privilege('authenticated', 'bestie.catalogue_intake', 'select')
  and not has_table_privilege('authenticated', 'bestie.trusted_slugs', 'select') and not has_table_privilege('authenticated', 'bestie.area_centres', 'select')
  and has_table_privilege('service_role', 'bestie.catalogue_intake', 'insert'), 'only service_role can touch the tables');
select pg_temp.check(not has_function_privilege('anon', 'bestie.area_for(numeric, numeric)', 'execute')
  and not has_function_privilege('authenticated', 'bestie.area_for(numeric, numeric)', 'execute')
  and has_function_privilege('service_role', 'bestie.area_for(numeric, numeric)', 'execute'), 'only service_role can call area_for');


-- ===== Task 2: the queue functions =====
-- Everything below runs in one transaction that is rolled back, so later test files see the same database as before.
begin;
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000f2a01', 'q1@example.test'), ('00000000-0000-0000-0000-0000000f2a02', 'q2@example.test'),
  ('00000000-0000-0000-0000-0000000f2a03', 'q3@example.test'), ('00000000-0000-0000-0000-0000000f2a04', 'q4@example.test');
insert into bestie.members (id, home_area, adult_confirmed_at) values
  ('00000000-0000-0000-0000-0000000f2a01', 'Town Square', now()), ('00000000-0000-0000-0000-0000000f2a02', 'Town Square', now()),
  ('00000000-0000-0000-0000-0000000f2a03', 'Town Square', now()), ('00000000-0000-0000-0000-0000000f2a04', 'Town Square', now());
set role service_role;
-- Task 1's rows above would otherwise be taken too.
update bestie.catalogue_intake set state = 'done', updated_at = now();
insert into bestie.catalogue_runs (id, model) values
  ('00000000-0000-0000-0000-0000000f2c01', 'test-model'), ('00000000-0000-0000-0000-0000000f2c02', 'test-model');

-- host_of and normalise_name
select pg_temp.check(bestie.host_of('https://www.karmayoga.ae/classes') = 'karmayoga.ae'
  and bestie.host_of('http://karmayoga.ae') = 'karmayoga.ae' and bestie.host_of('https://Studio.Example.test:8443/x?y#z') = 'studio.example.test',
  'host_of: scheme, www, port, path and case do not matter');
select pg_temp.check(bestie.host_of('karmayoga.ae') is null and bestie.host_of(null) is null, 'host_of: no scheme, no host');
-- The twin of normaliseName in supabase/functions/admin/sweepRuns.ts (its outputs, worked by hand from the TS).
select pg_temp.check(bestie.normalise_name('Karma Yoga & Spa!') = 'karma yoga spa', 'normalise_name: "Karma Yoga & Spa!" is "karma yoga spa", as in TS');
select pg_temp.check(bestie.normalise_name('  The   Hot-Yoga  Studio, Dubai ') = 'the hotyoga studio', 'normalise_name: punctuation goes, spaces collapse, the word dubai goes');
select pg_temp.check(bestie.normalise_name('!!!') = '', 'normalise_name: nothing left is the empty string');

-- intake_upsert_overture
select pg_temp.check(bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-t2-1", "name": "Marina Flow", "website": "https://marinaflow.example.test/", "lat": 25.08, "lng": 55.14, "category": "yoga_studio", "confidence": 0.8}
]}$j$) = 1, 'a new Overture place is inserted (1)');
select pg_temp.check(bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-t2-1", "name": "Marina Flow Studio", "website": "https://marinaflow.example.test/", "lat": 25.08, "lng": 55.14, "category": "yoga_studio", "confidence": 0.9}
]}$j$) = 0, 'the same overtureId again inserts nothing');
select pg_temp.check((select count(*) = 1 and min(name) = 'Marina Flow Studio' and min(area) = 'Dubai Marina' and min(priority) = 3
  from bestie.catalogue_intake where overture_id = 'ov-t2-1'), 'it leaves one row, updated, with area_for''s area and priority 3');
update bestie.catalogue_intake set state = 'dropped', outcome = 'test', updated_at = now() where overture_id = 'ov-t2-1';
select bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-t2-1", "name": "Renamed", "website": "https://marinaflow.example.test/", "lat": 25.08, "lng": 55.14, "category": "yoga_studio", "confidence": 0.9}
]}$j$);
select pg_temp.check((select state = 'dropped' and name = 'Marina Flow Studio' from bestie.catalogue_intake where overture_id = 'ov-t2-1'),
  'a row that is not queued is never touched');
insert into bestie.places (source, source_id, name, status, website) values ('google', 'q-known', 'Known Gym', 'approved', 'https://www.knowngym.example.test/home');
select pg_temp.check(bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-t2-2", "name": "Known Gym", "website": "https://knowngym.example.test", "lat": 25.08, "lng": 55.14, "category": "gym", "confidence": 0.9},
  {"overtureId": "ov-t2-3", "name": "Twin A", "website": "https://twin.example.test/a", "lat": 25.08, "lng": 55.14, "category": "gym", "confidence": 0.9},
  {"overtureId": "ov-t2-4", "name": "Twin B", "website": "https://www.twin.example.test/b", "lat": 25.08, "lng": 55.14, "category": "gym", "confidence": 0.9},
  {"overtureId": "ov-t2-5", "name": "Low", "website": "https://low.example.test", "lat": 25.08, "lng": 55.14, "category": "gym", "confidence": 0.4},
  {"overtureId": "ov-t2-6", "name": "Plain", "website": "http://plain.example.test", "lat": 25.08, "lng": 55.14, "category": "gym", "confidence": 0.9}
]}$j$) = 3, 'R11: two names on one host are both queued; a place already there by host and name and confidence under 0.5 are not; an http site is kept (3 of 5)');
select pg_temp.check((select overture_id = 'ov-t2-2' and lat = 25.08 from bestie.places where source_id = 'q-known'),
  'R11: an import of a place already present by host and name attaches its overture_id');
select pg_temp.check((select count(*) = 2 from bestie.catalogue_intake where overture_id in ('ov-t2-3', 'ov-t2-4') and state = 'queued'),
  'R11: Twin A and Twin B (one host, two names) are both queued');
select pg_temp.check((select website = 'https://plain.example.test' from bestie.catalogue_intake where overture_id = 'ov-t2-6'),
  'R6: an http site is stored as https');
select pg_temp.raises($q$select bestie.intake_upsert_overture(jsonb_build_object('places',
  (select jsonb_agg(jsonb_build_object('overtureId', 'ov-many-' || g)) from generate_series(1, 501) g)))$q$, '22023', 'more than 500 places is refused');

-- intake_add
select pg_temp.check(bestie.intake_add('ren', null, null, 'https://www.karmayoga.ae/classes', 'Jumeirah', null, 'Lovely') = 'queued', 'a Ren link is queued');
select pg_temp.check((select priority = 1 from bestie.catalogue_intake where route = 'ren' and website = 'https://www.karmayoga.ae/classes'), 'at priority 1');
select pg_temp.check(bestie.intake_add('ren', null, null, 'https://karmayoga.ae', null, null, 'Again') = 'queued'
  and (select count(*) = 1 from bestie.catalogue_intake where bestie.host_of(website) = 'karmayoga.ae'), 'R7: the same host queued again joins the queued row');
update bestie.catalogue_intake set state = 'taken', updated_at = now() where bestie.host_of(website) = 'karmayoga.ae';
select pg_temp.check(bestie.intake_add('ren', null, null, 'https://karmayoga.ae', null, null, null) = 'duplicate', 'a host on a taken row is a duplicate');
update bestie.catalogue_intake set state = 'done', updated_at = now() where bestie.host_of(website) = 'karmayoga.ae';
select pg_temp.check(bestie.intake_add('ren', null, null, 'https://karmayoga.ae', null, null, null) = 'duplicate', 'a host on a done row is a duplicate');
insert into bestie.places (source, source_id, name, status, website) values ('google', 'q-dup', 'Dup Gym', 'approved', 'https://dupgym.example.test');
select pg_temp.check(bestie.intake_add('ren', null, null, 'https://dupgym.example.test/x', null, null, null) = 'duplicate', 'a host already on a place without an overture_id is a duplicate');
select pg_temp.check(bestie.intake_add('ren', null, null, 'https://knowngym.example.test/x', null, null, null) = 'queued',
  'R11: a host on a place with an overture_id is not a duplicate (it may be another branch)');
select pg_temp.check(bestie.intake_add('member', '00000000-0000-0000-0000-0000000f2a01', 'One', 'https://m-one.example.test', 'Town Square', 'move', null) = 'queued'
  and bestie.intake_add('member', '00000000-0000-0000-0000-0000000f2a01', 'Two', 'https://m-two.example.test', 'Town Square', 'meal', null) = 'queued'
  and bestie.intake_add('member', '00000000-0000-0000-0000-0000000f2a01', 'Three', 'https://m-three.example.test', 'Town Square', 'move', null) = 'queued',
  'a Member queues three suggestions in a day');
select pg_temp.check(bestie.intake_add('member', '00000000-0000-0000-0000-0000000f2a01', 'Four', 'https://m-four.example.test', 'Town Square', 'move', null) = 'tooMany',
  'the fourth that day is tooMany');
select pg_temp.check((select count(*) = 3 and min(priority) = 2 and max(priority) = 2 from bestie.catalogue_intake where submitted_by = '00000000-0000-0000-0000-0000000f2a01'),
  'three member rows at priority 2, none for the refused one');
update bestie.catalogue_intake set created_at = now() - interval '1 day' where submitted_by = '00000000-0000-0000-0000-0000000f2a01';
select pg_temp.check(bestie.intake_add('member', '00000000-0000-0000-0000-0000000f2a01', 'Four', 'https://m-four.example.test', 'Town Square', 'move', null) = 'queued',
  'yesterday''s suggestions do not count today');
select pg_temp.raises($q$select bestie.intake_add('overture', null, 'X', 'https://x.example.test', null, null, null)$q$, '22023', 'intake_add takes only ren and member');

-- R7: one row per host, whichever route comes first.
select bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-r7-1", "name": "Ov First", "website": "https://ovfirst.example.test", "lat": 25.21, "lng": 55.25, "category": "spa", "confidence": 0.8}
]}$j$);
select pg_temp.check(bestie.intake_add('ren', null, null, 'https://www.ovfirst.example.test/spa', 'Jumeirah', null, 'Ren likes it') = 'queued',
  'R7: Ren pasting a host Overture queued answers queued');
select pg_temp.check((select count(*) = 2 from bestie.catalogue_intake where bestie.host_of(website) = 'ovfirst.example.test')
  and (select priority = 1 and note = 'Ren likes it' from bestie.catalogue_intake where route = 'ren' and bestie.host_of(website) = 'ovfirst.example.test'),
  'R11: as its own Ren row at priority 1 (the morning match joins it to Overture), not on the Overture row');
select pg_temp.check(bestie.intake_add('member', '00000000-0000-0000-0000-0000000f2a02', 'Ov First', 'https://ovfirst.example.test', 'Jumeirah', 'move', 'Mine') = 'queued',
  'a Member on the same host answers queued');
select pg_temp.check((select count(*) = 2 from bestie.catalogue_intake where bestie.host_of(website) = 'ovfirst.example.test')
  and (select priority = 1 and submitted_by = '00000000-0000-0000-0000-0000000f2a02' and note = 'Ren likes it'
       from bestie.catalogue_intake where route = 'ren' and bestie.host_of(website) = 'ovfirst.example.test'),
  'a Member on the same host joins the Ren row, never lowers the priority, and fills only what is empty');
select bestie.intake_add('ren', null, 'Ren First', 'https://renfirst.example.test/home', 'Jumeirah', null, null);
select pg_temp.check(bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-r7-2", "name": "Ren First", "website": "http://www.renfirst.example.test", "lat": 25.2101, "lng": 55.2501, "category": "yoga_studio", "confidence": 0.9}
]}$j$) = 0, 'R7: an import whose host and name are on a queued Ren row inserts nothing');
select pg_temp.check((select count(*) = 1 and min(overture_id) = 'ov-r7-2' and min(lat) = 25.2101 and min(lng) = 55.2501 and min(overture_category) = 'yoga_studio'
  and min(route) = 'ren' from bestie.catalogue_intake where bestie.host_of(website) = 'renfirst.example.test'), 'and the Ren row takes Overture''s id, position and category');
insert into bestie.places (source, source_id, name, status, website) values ('google', 'q-nopos', 'No Position Spa', 'approved', 'https://noposition.example.test');
select pg_temp.check(bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-r7-3", "name": "No Position Spa", "website": "https://noposition.example.test/", "lat": 25.11, "lng": 55.245, "category": "spa", "confidence": 0.9}
]}$j$) = 0, 'R7: an import whose host is on a place inserts nothing');
select pg_temp.check((select overture_id = 'ov-r7-3' and lat = 25.11 and lng = 55.245 from bestie.places where source_id = 'q-nopos'),
  'and a place without a position takes the Overture id and position');
select pg_temp.check(not exists (select 1 from bestie.catalogue_intake where overture_id in ('ov-r7-2', 'ov-r7-3') and route = 'overture'), 'no queue row is made for either');

-- intake_take: order, then matching
update bestie.catalogue_intake set state = 'done', updated_at = now() where state = 'queued';
insert into bestie.catalogue_intake (route, priority, name, website, lat, lng, overture_id, overture_category, overture_confidence, area, created_at) values
  ('overture', 3, 'Ov Early Other', 'https://ov-early.example.test', 25.22, 55.42, 'ov-t2-o1', 'gym', 0.9, 'Mirdif', now() - interval '3 hours'),
  ('overture', 3, 'Ov Late Member Area', 'https://ov-late.example.test', 25.015, 55.29, 'ov-t2-o2', 'gym', 0.9, 'Town Square', now() - interval '1 hour');
insert into bestie.catalogue_intake (route, priority, name, website, submitted_by, created_at) values
  ('member', 2, 'Member Pick', 'https://member-pick.example.test', '00000000-0000-0000-0000-0000000f2a02', now() - interval '4 hours');
insert into bestie.catalogue_intake (route, priority, name, website, created_at) values
  ('ren', 1, 'Ren Pick', 'https://ren-pick.example.test', now() - interval '2 hours');
create temp table took as select * from bestie.intake_take('00000000-0000-0000-0000-0000000f2c01', 10);
select pg_temp.check((select array_agg(name order by ord) from (select name, row_number() over () as ord from took) t)
  = array['Ren Pick', 'Member Pick', 'Ov Late Member Area', 'Ov Early Other'],
  'intake_take: ren, then member, then overture, Member areas first');
select pg_temp.check((select bool_and(state = 'taken' and taken_by_run = '00000000-0000-0000-0000-0000000f2c01') from bestie.catalogue_intake where id in (select id from took)),
  'the rows taken are marked taken by the run');
select pg_temp.check(not exists (select 1 from bestie.intake_take('00000000-0000-0000-0000-0000000f2c02', 10)), 'a second run finds nothing left');

-- intake_drop
select pg_temp.check(bestie.intake_drop('00000000-0000-0000-0000-0000000f2c02', (select id from took where name = 'Ren Pick'), 'no own website') = 'notTaken',
  'dropping from the wrong run is notTaken');
select pg_temp.check(bestie.intake_drop('00000000-0000-0000-0000-0000000f2c01', (select id from took where name = 'Ren Pick'), 'no own website') = 'dropped',
  'dropping from its run is dropped');
select pg_temp.check((select state = 'dropped' and outcome = 'no own website' from bestie.catalogue_intake where name = 'Ren Pick'), 'with the reason as its outcome');
select pg_temp.check(bestie.intake_drop('00000000-0000-0000-0000-0000000f2c01', (select id from took where name = 'Ren Pick'), 'again') = 'notTaken',
  'a dropped row cannot be dropped again');
select pg_temp.raises($q$select bestie.intake_drop('00000000-0000-0000-0000-0000000f2c01', (select id from took where name = 'Member Pick'), '')$q$,
  '22023', 'an empty reason is refused');
select pg_temp.raises($q$select bestie.intake_drop('00000000-0000-0000-0000-0000000f2c01', (select id from took where name = 'Member Pick'), repeat('x', 201))$q$,
  '22023', 'a reason over 200 characters is refused');

-- intake_outcome
select bestie.intake_outcome((select id from took where name = 'Member Pick'), 'pending');
select pg_temp.check((select state = 'done' and outcome = 'pending' from bestie.catalogue_intake where name = 'Member Pick'), 'intake_outcome sets done and the outcome');

-- A stale taken row comes back
update bestie.catalogue_intake set state = 'done', updated_at = now() where state in ('queued', 'taken');
insert into bestie.catalogue_intake (route, priority, name, website, state, taken_by_run, tries, updated_at) values
  ('ren', 1, 'Stale Once', 'https://stale-once.example.test', 'taken', '00000000-0000-0000-0000-0000000f2c01', 0, now() - interval '7 hours'),
  ('ren', 1, 'Stale Thrice', 'https://stale-thrice.example.test', 'taken', '00000000-0000-0000-0000-0000000f2c01', 2, now() - interval '7 hours'),
  ('ren', 1, 'Fresh Taken', 'https://fresh-taken.example.test', 'taken', '00000000-0000-0000-0000-0000000f2c01', 0, now() - interval '5 hours');
select count(*) from bestie.intake_take('00000000-0000-0000-0000-0000000f2c02', 10);
select pg_temp.check((select tries = 1 and state = 'taken' and taken_by_run = '00000000-0000-0000-0000-0000000f2c02' from bestie.catalogue_intake where name = 'Stale Once'),
  'a row taken for over 6 hours comes back with tries = 1 (and the next run takes it)');
select pg_temp.check((select tries = 3 and state = 'failed' from bestie.catalogue_intake where name = 'Stale Thrice'), 'a row at 3 tries goes to failed');
select pg_temp.check((select tries = 0 and state = 'taken' and taken_by_run = '00000000-0000-0000-0000-0000000f2c01' from bestie.catalogue_intake where name = 'Fresh Taken'),
  'a row taken under 6 hours ago is left alone');

-- intake_match_overture, through intake_take
update bestie.catalogue_intake set state = 'done', updated_at = now() where state in ('queued', 'taken');
select pg_temp.check(bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-karma", "name": "Karma Yoga", "website": "http://karmayoga.ae", "lat": 25.21, "lng": 55.25, "category": "yoga_studio", "confidence": 0.9}
]}$j$) = 1, 'an Overture place at http://karmayoga.ae is queued');
select pg_temp.check((select website = 'https://karmayoga.ae' from bestie.catalogue_intake where overture_id = 'ov-karma'), 'stored as https://karmayoga.ae');
insert into bestie.catalogue_intake (route, priority, name, website, area) values
  ('ren', 1, null, 'https://www.karmayoga.ae/classes', 'Jumeirah');
create temp table took2 as select * from bestie.intake_take('00000000-0000-0000-0000-0000000f2c01', 10);
select pg_temp.check((select count(*) = 1 and min(overture_id) = 'ov-karma' and min(lat) = 25.21 and min(lng) = 55.25 and min(overture_category) = 'yoga_studio'
  from took2 where route = 'ren'), 'a Ren link matches the Overture row by host and intake_take returns it with Overture''s id, position and category');
select pg_temp.check((select state = 'done' and outcome = 'merged' from bestie.catalogue_intake where route = 'overture' and overture_id = 'ov-karma'),
  'the Overture row it matched is done and merged');
select pg_temp.check((select count(*) = 1 from took2) and not exists (select 1 from took2 where route = 'overture'),
  'taken in the same batch, the merged Overture row is not returned to the run');
select pg_temp.check(not exists (select 1 from bestie.intake_take('00000000-0000-0000-0000-0000000f2c01', 10)), 'and is never taken');
-- R9: an Overture row already merged is never matched again.
insert into bestie.catalogue_intake (route, priority, name, website, lat, lng, overture_id, overture_category, overture_confidence, area) values
  ('overture', 3, 'Twice Studio', 'https://twice.example.test', 25.21, 55.25, 'ov-twice', 'gym', 0.9, 'Jumeirah');
insert into bestie.catalogue_intake (id, route, priority, name, website, area, created_at) values
  ('00000000-0000-0000-0000-0000000f2d11', 'ren', 1, null, 'https://twice.example.test/a', 'Jumeirah', now() - interval '2 minutes'),
  ('00000000-0000-0000-0000-0000000f2d12', 'ren', 1, null, 'https://www.twice.example.test/b', 'Jumeirah', now() - interval '1 minute');
select count(*) from bestie.intake_take('00000000-0000-0000-0000-0000000f2c01', 10);
select pg_temp.check((select overture_id = 'ov-twice' from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f2d11')
  and (select overture_id is null from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f2d12'),
  'R9: two Ren rows on one Overture row''s host: only the first gets the overture_id');
select pg_temp.check((select state = 'done' and outcome = 'merged' from bestie.catalogue_intake where overture_id = 'ov-twice' and route = 'overture'),
  'and the Overture row is merged once');
update bestie.catalogue_intake set state = 'done', updated_at = now() where state in ('queued', 'taken');
-- By name near the area centre when the host differs.
insert into bestie.catalogue_intake (route, priority, name, website, lat, lng, overture_id, overture_category, overture_confidence, area) values
  ('overture', 3, 'The Sound Room', 'https://soundroom-old.example.test', 25.0155, 55.2905, 'ov-sound', 'spa', 0.8, 'Town Square'),
  ('overture', 3, 'Far Sound Room', 'https://far-sound.example.test', 25.22, 55.42, 'ov-far', 'spa', 0.8, 'Mirdif');
insert into bestie.catalogue_intake (id, route, priority, name, website, area, submitted_by) values
  ('00000000-0000-0000-0000-0000000f2d01', 'member', 2, 'the Sound Room!', 'https://thesoundroom.example.test', 'Town Square', '00000000-0000-0000-0000-0000000f2a03'),
  ('00000000-0000-0000-0000-0000000f2d02', 'member', 2, 'Far Sound Room', 'https://far-other.example.test', 'Town Square', '00000000-0000-0000-0000-0000000f2a04');
select pg_temp.check(bestie.intake_match_overture('00000000-0000-0000-0000-0000000f2d01'), 'a same-name Overture row within 1.5 km of the area centre matches');
select pg_temp.check((select overture_id = 'ov-sound' and lat = 25.0155 from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f2d01'), 'and its id and position are copied');
select pg_temp.check(not bestie.intake_match_overture('00000000-0000-0000-0000-0000000f2d02'), 'the same name over 1.5 km from the area centre does not match');
select pg_temp.check((select overture_id is null and lat is null from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f2d02'), 'and nothing is copied');
-- A place that already has an Overture id matches too.
insert into bestie.places (source, source_id, name, status, website, lat, lng, overture_id)
  values ('overture', 'ov-placed', 'Placed Spa', 'pending', 'http://www.placedspa.example.test/', 25.2, 55.26, 'ov-placed');
insert into bestie.catalogue_intake (id, route, priority, name, website) values
  ('00000000-0000-0000-0000-0000000f2d03', 'ren', 1, null, 'https://placedspa.example.test/book');
select pg_temp.check(bestie.intake_match_overture('00000000-0000-0000-0000-0000000f2d03'), 'a place with an overture_id and the same host matches');
select pg_temp.check((select overture_id = 'ov-placed' and lat = 25.2 from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f2d03'),
  'and its id and position are copied');

-- R11: a chain on one host
update bestie.catalogue_intake set state = 'done', updated_at = now() where state in ('queued', 'taken');
select pg_temp.check(bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-ff-mg", "name": "Fitness First Marina Gate", "website": "https://www.fitnessfirst-me.example.test/marina-gate", "lat": 25.081, "lng": 55.141, "category": "gym", "confidence": 0.9},
  {"overtureId": "ov-ff-mc", "name": "Fitness First Motor City", "website": "https://fitnessfirst-me.example.test/motor-city", "lat": 25.045, "lng": 55.24, "category": "gym", "confidence": 0.9}
]}$j$) = 2, 'R11: two Overture branches on one host are both queued');
insert into bestie.catalogue_intake (id, route, priority, name, website, area) values
  ('00000000-0000-0000-0000-0000000f2d21', 'ren', 1, 'Fitness First Marina Gate', 'https://fitnessfirst-me.example.test', 'Dubai Marina'),
  ('00000000-0000-0000-0000-0000000f2d22', 'ren', 1, 'Fitness First', 'https://fitnessfirst-me.example.test/join', 'Dubai Marina');
select pg_temp.check(bestie.intake_match_overture('00000000-0000-0000-0000-0000000f2d21'), 'R11: a Ren link to the chain host with a branch name matches');
select pg_temp.check((select overture_id = 'ov-ff-mg' from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f2d21'),
  'R11: not by host (ambiguous) but by name near the area centre: its branch');
select pg_temp.check(not bestie.intake_match_overture('00000000-0000-0000-0000-0000000f2d22'), 'R11: a Ren link to the chain host with no branch name matches nothing');
select pg_temp.check((select overture_id is null from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f2d22'), 'and takes no Overture id');
select pg_temp.check((select state = 'queued' from bestie.catalogue_intake where overture_id = 'ov-ff-mc' and route = 'overture'),
  'the other branch stays queued');

-- Locks
select pg_temp.check(not exists (
  select 1 from (values ('bestie.host_of(text)'), ('bestie.normalise_name(text)'), ('bestie.intake_upsert_overture(jsonb)'),
    ('bestie.intake_add(text, uuid, text, text, text, text, text)'), ('bestie.intake_take(uuid, integer)'), ('bestie.intake_match_overture(uuid)'),
    ('bestie.intake_drop(uuid, uuid, text)'), ('bestie.intake_outcome(uuid, text)')) f(sig)
  where has_function_privilege('anon', f.sig, 'execute') or has_function_privilege('authenticated', f.sig, 'execute')
    or not has_function_privilege('service_role', f.sig, 'execute')), 'only service_role can call the queue functions');
rollback;


-- ===== Task 3: finds v2 (trusted lane, sources, undo, remove, Google compliance) =====
-- One transaction, rolled back like Task 2's.
begin;
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f3a01', 'ren3@example.test');
set role service_role;
update bestie.catalogue_intake set state = 'done', updated_at = now() where state in ('queued', 'taken');
insert into bestie.catalogue_runs (id, model) values
  ('00000000-0000-0000-0000-0000000f3c01', 'test-model'), ('00000000-0000-0000-0000-0000000f3c02', 'test-model'),
  ('00000000-0000-0000-0000-0000000f3c03', 'test-model'), ('00000000-0000-0000-0000-0000000f3c04', 'test-model'),
  ('00000000-0000-0000-0000-0000000f3c05', 'test-model'), ('00000000-0000-0000-0000-0000000f3c06', 'test-model');

-- A find as the door sends it. Google's lat and lng are always in it (1.5, 1.5): they must never be stored.
create or replace function pg_temp.find3(p_run text, p_place text, p_slugs text[], p_extra jsonb default '{}') returns jsonb
  language sql as $$
  select jsonb_build_object('runId', p_run, 'placeId', p_place, 'name', 'Find ' || p_place, 'area', 'Dubai Marina',
    'website', 'https://' || p_place || '.example.test/', 'sourceUrl', 'https://' || p_place || '.example.test/',
    'lat', 1.5, 'lng', 1.5, 'openingHours', jsonb_build_object('mon', '07-21'),
    'activities', (select jsonb_agg(jsonb_build_object('slug', s, 'priceMinAed', 80, 'priceMaxAed', 120, 'durationMin', 60,
      'priceSource', 'https://' || p_place || '.example.test/prices')) from unnest(p_slugs) s)) || p_extra
$$;

-- The trusted lane: a brand-new place
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c01', 't3-new', '{yoga}', '{"trusted": true}')) = 'trusted',
  'a brand-new place with trusted: true answers trusted');
select pg_temp.check((select status = 'approved' and approved_at is not null and approved_by is null and run_id = '00000000-0000-0000-0000-0000000f3c01'
  from bestie.places where source_id = 't3-new'), 'it is approved, with approved_at and no approver');
select pg_temp.check((select count(*) = 1 and bool_and(pa.status = 'approved') from bestie.place_activities pa join bestie.places p on p.id = pa.place_id
  where p.source_id = 't3-new'), 'its activity is approved');
select pg_temp.check((select count(*) = 1 from bestie.catalogue_reviews r join bestie.places p on p.id = r.place_id where p.source_id = 't3-new')
  and (select count(*) = 1 from bestie.catalogue_reviews r join bestie.places p on p.id = r.place_id where p.source_id = 't3-new'
       and r.target = 'place' and r.decision = 'approved' and r.decided_by is null and r.note = 'trusted lane'
       and r.run_id = '00000000-0000-0000-0000-0000000f3c01'), 'and one review row: place, approved, by nobody, note trusted lane, with the run');
select pg_temp.check(bestie.sweep_run_trusted('00000000-0000-0000-0000-0000000f3c01') = 1 and bestie.sweep_run_finds('00000000-0000-0000-0000-0000000f3c01') = 1,
  'it counts as one trusted find');
select pg_temp.check((select lat is null and lng is null and source = 'google' from bestie.places where source_id = 't3-new'),
  'with no intakeId, the lat and lng in p are not stored');

-- trusted on an existing pending place is not honoured
insert into bestie.places (id, source, source_id, name, status, area, website)
  values ('00000000-0000-0000-0000-0000000f3e01', 'google', 't3-pend', 'Pending Place', 'pending', 'Dubai Marina', 'https://t3-pend.example.test/');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, status)
  select '00000000-0000-0000-0000-0000000f3e01', id, 80, 120, 'pending' from bestie.catalogue_items where slug = 'yoga';
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c01', 't3-pend', '{yoga,sauna}', '{"trusted": true}')) = 'added',
  'trusted: true on a pending place with a new activity answers added');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c01', 't3-pend', '{yoga}', '{"trusted": true}')) = 'known',
  'and with nothing new answers known');
select pg_temp.check((select status = 'pending' from bestie.places where id = '00000000-0000-0000-0000-0000000f3e01')
  and not exists (select 1 from bestie.place_activities where place_id = '00000000-0000-0000-0000-0000000f3e01' and status <> 'pending')
  and not exists (select 1 from bestie.catalogue_reviews where place_id = '00000000-0000-0000-0000-0000000f3e01'), 'it stays pending, unreviewed');

-- The position comes only from the intake row
insert into bestie.catalogue_intake (id, route, priority, name, website, lat, lng, overture_id, overture_confidence, state, taken_by_run) values
  ('00000000-0000-0000-0000-0000000f3d01', 'overture', 3, 'Lat Studio', 'https://t3-lat.example.test', 25.08, 55.14, 'ov-t3-lat', 0.9, 'taken', '00000000-0000-0000-0000-0000000f3c01');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c01', 't3-lat', '{yoga}',
  '{"intakeId": "00000000-0000-0000-0000-0000000f3d01", "lat": 25.5, "lng": 55.5}')) = 'added', 'a find with an intakeId is added');
select pg_temp.check((select lat = 25.08 and lng = 55.14 and overture_id = 'ov-t3-lat' from bestie.places where source_id = 't3-lat'),
  'it stores the intake row''s lat and lng (not p''s) and its overture_id');
select pg_temp.check((select state = 'done' and outcome = 'added' and place_id = (select id from bestie.places where source_id = 't3-lat')
  from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f3d01'), 'the intake row is done, added, and points at the place (R2)');

-- Sources: overture and manual
insert into bestie.catalogue_intake (id, route, priority, name, website, lat, lng, overture_id, overture_confidence, state, taken_by_run) values
  ('00000000-0000-0000-0000-0000000f3d02', 'overture', 3, 'Focus One', 'https://rf1.example.test', 25.2, 55.26, 'ov-rf1', 0.9, 'taken', '00000000-0000-0000-0000-0000000f3c02');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c02', 'rf1', '{yoga}',
  '{"intakeId": "00000000-0000-0000-0000-0000000f3d02", "source": "overture", "sourceId": "ov-rf1"}')) = 'added', 'an Overture-sourced find is added');
select pg_temp.check((select source = 'overture' and source_id = 'ov-rf1' and overture_id = 'ov-rf1' and lat = 25.2 from bestie.places where source_id = 'ov-rf1'),
  'stored with source overture and the Overture id');
-- R13: a manual place's source_id is its intake row's id.
insert into bestie.catalogue_intake (id, route, priority, name, website, state, taken_by_run) values
  ('00000000-0000-0000-0000-0000000f3d21', 'ren', 1, 'Manual Studio', 'https://t3-man.example.test', 'taken', '00000000-0000-0000-0000-0000000f3c02'),
  ('00000000-0000-0000-0000-0000000f3d22', 'ren', 1, 'Manchain Marina', 'https://manchain.example.test/marina', 'taken', '00000000-0000-0000-0000-0000000f3c02'),
  ('00000000-0000-0000-0000-0000000f3d23', 'ren', 1, 'Manchain Deira', 'https://manchain.example.test/deira', 'taken', '00000000-0000-0000-0000-0000000f3c02'),
  ('00000000-0000-0000-0000-0000000f3d24', 'member', 2, 'Manchain Marina!', 'https://www.manchain.example.test/', 'taken', '00000000-0000-0000-0000-0000000f3c02');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c02', 't3-man', '{yoga}',
  '{"source": "manual", "sourceId": "00000000-0000-0000-0000-0000000f3d21", "intakeId": "00000000-0000-0000-0000-0000000f3d21"}')) = 'added', 'a manual find is added');
select pg_temp.check((select source = 'manual' and lat is null from bestie.places where source_id = '00000000-0000-0000-0000-0000000f3d21'),
  'stored with the intake row''s id as source_id (R13)');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c02', 'mc-marina', '{yoga}',
  '{"source": "manual", "sourceId": "00000000-0000-0000-0000-0000000f3d22", "intakeId": "00000000-0000-0000-0000-0000000f3d22",
    "name": "Manchain Marina", "website": "https://manchain.example.test/marina"}')) = 'added', 'R13: a manual branch on a chain host is added');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c02', 'mc-deira', '{yoga}',
  '{"source": "manual", "sourceId": "00000000-0000-0000-0000-0000000f3d23", "intakeId": "00000000-0000-0000-0000-0000000f3d23",
    "name": "Manchain Deira", "website": "https://manchain.example.test/deira"}')) = 'added', 'R13: a second manual branch on that host with another name is added');
select pg_temp.check((select count(*) = 2 from bestie.places where source = 'manual' and bestie.host_of(website) = 'manchain.example.test'),
  'R13: two manual finds on one host with different names are two places');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c02', 'mc-marina2', '{yoga}',
  '{"source": "manual", "sourceId": "00000000-0000-0000-0000-0000000f3d24", "intakeId": "00000000-0000-0000-0000-0000000f3d24",
    "name": "Manchain Marina!", "website": "https://www.manchain.example.test/"}')) = 'known',
  'R13: a manual find on that host with the same normalised name answers known');
select pg_temp.check((select count(*) = 2 from bestie.places where source = 'manual' and bestie.host_of(website) = 'manchain.example.test'), 'and no third place is made');
select pg_temp.check((select place_id = (select id from bestie.places where source_id = '00000000-0000-0000-0000-0000000f3d22')
  from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f3d24'), 'its intake row points at the Marina branch');
select pg_temp.raises($q$select bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c02', 't3-bad', '{yoga}', '{"source": "osm"}'))$q$,
  '22023', 'an unknown source is refused');

-- Review Focus 1: the same venue twice (Overture, then Ren pastes its site, held by another run so not merged at take)
insert into bestie.catalogue_intake (id, route, priority, name, website, state, taken_by_run) values
  ('00000000-0000-0000-0000-0000000f3d03', 'ren', 1, null, 'https://www.rf1.example.test/book', 'taken', '00000000-0000-0000-0000-0000000f3c03');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c03', 'g-rf1', '{yoga}',
  '{"intakeId": "00000000-0000-0000-0000-0000000f3d03", "website": "https://www.rf1.example.test/book", "name": "Find rf1!", "trusted": true}')) = 'known',
  'Focus 1: a Ren find on the host and name of an Overture place answers known');
select pg_temp.check((select count(*) = 1 from bestie.places where bestie.host_of(website) = 'rf1.example.test')
  and not exists (select 1 from bestie.places where source_id = 'g-rf1'), 'and there is one place, not two');
select pg_temp.check((select state = 'done' and outcome = 'known' and place_id = (select id from bestie.places where source_id = 'ov-rf1')
  from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f3d03'), 'its intake row is known and points at the Overture place');
insert into bestie.catalogue_intake (id, route, priority, name, website, overture_id, state, taken_by_run) values
  ('00000000-0000-0000-0000-0000000f3d04', 'member', 2, null, 'https://rf1-other.example.test', 'ov-rf1', 'taken', '00000000-0000-0000-0000-0000000f3c03');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c03', 'g-rf1b', '{yoga}',
  '{"intakeId": "00000000-0000-0000-0000-0000000f3d04"}')) = 'known'
  and not exists (select 1 from bestie.places where source_id = 'g-rf1b'), 'a find whose intake row carries the same overture_id is known too');

-- R11: two branches on one host become two places
insert into bestie.catalogue_intake (id, route, priority, name, website, lat, lng, overture_id, overture_confidence, state, taken_by_run) values
  ('00000000-0000-0000-0000-0000000f3d11', 'overture', 3, 'Chain Marina Gate', 'https://chain3.example.test/mg', 25.081, 55.141, 'ov-ch-mg', 0.9, 'taken', '00000000-0000-0000-0000-0000000f3c03'),
  ('00000000-0000-0000-0000-0000000f3d12', 'overture', 3, 'Chain Motor City', 'https://chain3.example.test/mc', 25.045, 55.24, 'ov-ch-mc', 0.9, 'taken', '00000000-0000-0000-0000-0000000f3c03');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c03', 'ch-mg', '{strength}',
  '{"intakeId": "00000000-0000-0000-0000-0000000f3d11", "source": "overture", "sourceId": "ov-ch-mg", "name": "Chain Marina Gate", "website": "https://chain3.example.test/mg"}')) = 'added',
  'R11: the first branch is added');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c03', 'ch-mc', '{strength}',
  '{"intakeId": "00000000-0000-0000-0000-0000000f3d12", "source": "overture", "sourceId": "ov-ch-mc", "name": "Chain Motor City", "website": "https://chain3.example.test/mc"}')) = 'added',
  'R11: the second branch on the same host is added too');
select pg_temp.check((select count(*) = 2 from bestie.places where bestie.host_of(website) = 'chain3.example.test'), 'as two places');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c03', 'g-ch-x', '{strength}',
  '{"name": "Chain Business Bay", "website": "https://chain3.example.test/"}')) = 'added', 'R11: a Google find on the chain host with another name is added');
select pg_temp.check((select count(*) = 3 from bestie.places where bestie.host_of(website) = 'chain3.example.test'), 'as a new place');

-- Review Focus 2: a find for an approved place
insert into bestie.places (id, source, source_id, name, lat, lng, status, area, website, approved_at, approved_by)
  values ('00000000-0000-0000-0000-0000000f3e02', 'google', 't3-appr', 'Approved Place', 25.2, 55.27, 'approved', 'Dubai Marina',
    'https://t3-appr.example.test/', now(), '00000000-0000-0000-0000-0000000f3a01');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, status)
  select '00000000-0000-0000-0000-0000000f3e02', id, 80, 120, 'approved' from bestie.catalogue_items where slug = 'yoga';
insert into bestie.catalogue_reviews (target, place_id, decision, decided_by)
  values ('place', '00000000-0000-0000-0000-0000000f3e02', 'approved', '00000000-0000-0000-0000-0000000f3a01');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c03', 't3-appr', '{yoga}', '{"trusted": true}')) = 'known',
  'Focus 2: a find for an approved place answers known');
select pg_temp.check((select status = 'approved' and approved_by = '00000000-0000-0000-0000-0000000f3a01' from bestie.places where id = '00000000-0000-0000-0000-0000000f3e02')
  and (select count(*) = 1 from bestie.catalogue_reviews where place_id = '00000000-0000-0000-0000-0000000f3e02'), 'it stays approved and nothing is re-reviewed');

-- remove_trusted_place
select pg_temp.check(bestie.remove_trusted_place('00000000-0000-0000-0000-0000000f3a01', '00000000-0000-0000-0000-0000000f3e02', 'not_a_fit', null) = 'notTrusted',
  'removing a place Ren approved answers notTrusted');
select pg_temp.check(bestie.remove_trusted_place('00000000-0000-0000-0000-0000000f3a01', '00000000-0000-0000-0000-0000000f3e01', 'not_a_fit', null) = 'notApproved',
  'removing a pending place answers notApproved');
select pg_temp.check((select status = 'approved' from bestie.places where id = '00000000-0000-0000-0000-0000000f3e02'), 'and neither changed');
select pg_temp.check(bestie.remove_trusted_place('00000000-0000-0000-0000-0000000f3a01', (select id from bestie.places where source_id = 't3-new'),
  'doesnt_feel_right', 'Not for us') = 'removed', 'removing a trusted place answers removed');
select pg_temp.check((select status = 'rejected' and reviewed_by = '00000000-0000-0000-0000-0000000f3a01' from bestie.places where source_id = 't3-new')
  and not exists (select 1 from bestie.place_activities pa join bestie.places p on p.id = pa.place_id where p.source_id = 't3-new' and pa.status <> 'rejected'),
  'the place and its activities are rejected');
select pg_temp.check((select count(*) = 1 from bestie.catalogue_reviews r join bestie.places p on p.id = r.place_id where p.source_id = 't3-new'
  and r.target = 'place' and r.decision = 'rejected' and r.reason = 'doesnt_feel_right' and r.note = 'Not for us'
  and r.decided_by = '00000000-0000-0000-0000-0000000f3a01' and r.run_id = '00000000-0000-0000-0000-0000000f3c01'), 'with a rejected review row like decide_place''s');
select pg_temp.check(bestie.remove_trusted_place('00000000-0000-0000-0000-0000000f3a01', (select id from bestie.places where source_id = 't3-new'), 'other', null) = 'notApproved',
  'removing it again answers notApproved');
select pg_temp.raises($q$select bestie.remove_trusted_place('00000000-0000-0000-0000-0000000f3a01', '00000000-0000-0000-0000-0000000f3e02', 'bad_run', null)$q$,
  'P0001', 'bad_run is written only by undo');

-- Review Focus 3: a trusted approval undone, then found again
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c04', 't3-undo', '{yoga}', '{"trusted": true}')) = 'trusted',
  'a trusted add in a run');
update bestie.catalogue_runs set status = 'done', finished_at = now() where id = '00000000-0000-0000-0000-0000000f3c04';
select bestie.undo_catalogue_run('00000000-0000-0000-0000-0000000f3a01', '00000000-0000-0000-0000-0000000f3c04') as undo3 \gset
select pg_temp.check((:'undo3'::jsonb ->> 'result') = 'undone' and (:'undo3'::jsonb ->> 'rejected')::int = 2,
  'Focus 3: undo answers undone and counts the trusted place and its activity as rejected (2)');
select pg_temp.check((select status = 'rejected' from bestie.places where source_id = 't3-undo')
  and (select reason = 'bad_run' and decided_by = '00000000-0000-0000-0000-0000000f3a01' from bestie.catalogue_reviews r join bestie.places p on p.id = r.place_id
       where p.source_id = 't3-undo' and r.target = 'place' order by r.decided_at desc, r.id desc limit 1)
  and not exists (select 1 from bestie.place_activities pa join bestie.places p on p.id = pa.place_id where p.source_id = 't3-undo' and pa.status <> 'rejected'),
  'the trusted place and its activity are rejected as bad_run');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c05', 't3-undo', '{yoga}', '{"trusted": true}')) = 'added',
  'found again with trusted: true, it answers added, not trusted');
select pg_temp.check((select status = 'pending' and run_id = '00000000-0000-0000-0000-0000000f3c05' from bestie.places where source_id = 't3-undo'),
  'and it is back in Ren''s list as pending');

-- Focus 3 through the real pipeline: a Ren row taken, found trusted, the run undone; the row is queued again,
-- taken the next day, and the new find comes back pending (the bad_run return path), never trusted.
insert into bestie.catalogue_runs (id, model) values
  ('00000000-0000-0000-0000-0000000f3c09', 'test-model'), ('00000000-0000-0000-0000-0000000f3c10', 'test-model');
update bestie.catalogue_intake set state = 'done', updated_at = now() where state in ('queued', 'taken');
insert into bestie.catalogue_intake (id, route, priority, name, website, area) values
  ('00000000-0000-0000-0000-0000000f3d31', 'ren', 1, null, 'https://t3-pipe.example.test/', 'Dubai Marina');
select pg_temp.check((select array_agg(id) = array['00000000-0000-0000-0000-0000000f3d31'::uuid]
  from bestie.intake_take('00000000-0000-0000-0000-0000000f3c09', 10)), 'pipeline: the Ren row is taken by the first run');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c09', 't3-pipe', '{yoga}',
  '{"trusted": true, "source": "manual", "sourceId": "00000000-0000-0000-0000-0000000f3d31", "intakeId": "00000000-0000-0000-0000-0000000f3d31",
    "website": "https://t3-pipe.example.test/"}')) = 'trusted', 'pipeline: its find goes in trusted');
update bestie.catalogue_runs set status = 'done', finished_at = now() where id = '00000000-0000-0000-0000-0000000f3c09';
select (bestie.undo_catalogue_run('00000000-0000-0000-0000-0000000f3a01', '00000000-0000-0000-0000-0000000f3c09') ->> 'result') as undo_pipe \gset
select pg_temp.check(:'undo_pipe' = 'undone', 'pipeline: the run is undone');
select pg_temp.check((select state = 'queued' and outcome is null and taken_by_run is null and place_id is null
  from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f3d31'), 'pipeline: undo puts the intake row back in the queue');
select pg_temp.check((select array_agg(id) = array['00000000-0000-0000-0000-0000000f3d31'::uuid]
  from bestie.intake_take('00000000-0000-0000-0000-0000000f3c10', 10)), 'pipeline: the next run takes the row again');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c10', 't3-pipe', '{yoga}',
  '{"trusted": true, "source": "manual", "sourceId": "00000000-0000-0000-0000-0000000f3d31", "intakeId": "00000000-0000-0000-0000-0000000f3d31",
    "website": "https://t3-pipe.example.test/"}')) = 'added', 'pipeline: found again with trusted: true, it answers added');
select pg_temp.check((select status = 'pending' and run_id = '00000000-0000-0000-0000-0000000f3c10'
  from bestie.places where source_id = '00000000-0000-0000-0000-0000000f3d31')
  and (select count(*) = 1 from bestie.places where source_id = '00000000-0000-0000-0000-0000000f3d31'),
  'pipeline: the same place is back in Ren''s list as pending');

-- Member suggestions never take the trusted lane, and the intake row's area wins over the find's.
insert into bestie.catalogue_intake (id, route, priority, name, website, area, state, taken_by_run) values
  ('00000000-0000-0000-0000-0000000f3d32', 'member', 2, 'Member Spot', 'https://t3-mem.example.test/', 'Jumeirah', 'taken', '00000000-0000-0000-0000-0000000f3c10');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c10', 't3-mem', '{yoga}',
  '{"trusted": true, "intakeId": "00000000-0000-0000-0000-0000000f3d32", "website": "https://t3-mem.example.test/"}')) = 'added',
  'a Member suggestion''s find with trusted: true answers added');
select pg_temp.check((select status = 'pending' and area = 'Jumeirah' from bestie.places where source_id = 't3-mem')
  and not exists (select 1 from bestie.catalogue_reviews r join bestie.places p on p.id = r.place_id where p.source_id = 't3-mem'),
  'it is pending, unreviewed, in the intake row''s area (Jumeirah, not the find''s Dubai Marina)');

-- Review Focus 4: the caps (20 trusted, then pending up to 10, then capped)
select pg_temp.check((select bool_and(r = 'trusted') and count(*) = 20 from (
  select bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c06', 'cap3-' || g, '{yoga}', '{"trusted": true}')) as r
  from generate_series(1, 20) g) s), '20 trusted adds in one run answer trusted');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c06', 'cap3-21', '{yoga}', '{"trusted": true}')) = 'added',
  'Focus 4: the 21st trusted find answers added');
select pg_temp.check((select status = 'pending' from bestie.places where source_id = 'cap3-21'), 'and goes in pending');
select pg_temp.check((select bool_and(r = 'added') and count(*) = 9 from (
  select bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c06', 'cap3-p' || g, '{yoga}')) as r
  from generate_series(1, 9) g) s), 'nine more pending finds fill the pending room (10)');
select pg_temp.check(bestie.sweep_run_trusted('00000000-0000-0000-0000-0000000f3c06') = 20 and bestie.sweep_run_finds('00000000-0000-0000-0000-0000000f3c06') = 30,
  '20 trusted of 30 finds');
insert into bestie.catalogue_intake (id, route, priority, name, website, state, taken_by_run) values
  ('00000000-0000-0000-0000-0000000f3d05', 'ren', 1, null, 'https://cap3-x.example.test', 'taken', '00000000-0000-0000-0000-0000000f3c06');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c06', 'cap3-x', '{yoga}',
  '{"trusted": true, "intakeId": "00000000-0000-0000-0000-0000000f3d05"}')) = 'capped' and not exists (select 1 from bestie.places where source_id = 'cap3-x'),
  'then the next answers capped and stores nothing');
select pg_temp.check((select state = 'queued' and taken_by_run is null and outcome = 'capped' from bestie.catalogue_intake where id = '00000000-0000-0000-0000-0000000f3d05'),
  'a capped intake row goes back to the queue for the next day');
-- Pending full but trusted room left: a pending find is capped, a trusted one is not.
insert into bestie.catalogue_runs (id, model) values ('00000000-0000-0000-0000-0000000f3c07', 'test-model');
select count(*) from (select bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c07', 'cap4-p' || g, '{yoga}')) from generate_series(1, 10) g) s;
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c07', 'cap4-x', '{yoga}')) = 'capped',
  'with 10 pending, a pending find is capped');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c07', 'cap4-t', '{yoga}', '{"trusted": true}')) = 'trusted',
  'but a trusted find still goes in');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find3('00000000-0000-0000-0000-0000000f3c07', 't3-pend', '{swim}')) = 'capped',
  'and a new activity on a place of another run is capped too');

-- sweep_daily leaves an Overture position
insert into bestie.places (id, source, source_id, name, lat, lng, status, area, fetched_at, overture_id) values
  ('00000000-0000-0000-0000-0000000f3e03', 'google', 't3-daily', 'Overture Position', 25.1, 55.2, 'approved', 'Dubai Marina', now() - interval '40 days', 'ov-t3-daily'),
  ('00000000-0000-0000-0000-0000000f3e04', 'google', 't3-daily-g', 'Google Position', 25.1, 55.2, 'approved', 'Dubai Marina', now() - interval '40 days', null);
select bestie.sweep_daily();
select pg_temp.check((select lat = 25.1 and lng = 55.2 from bestie.places where id = '00000000-0000-0000-0000-0000000f3e03'), 'sweep_daily leaves a place with an overture_id its position');
select pg_temp.check((select lat is null and lng is null from bestie.places where id = '00000000-0000-0000-0000-0000000f3e04'), 'and still clears an old Google one');

-- sweep_refresh_place takes nothing from Google but closed
insert into bestie.catalogue_runs (id, model) values ('00000000-0000-0000-0000-0000000f3c08', 'test-model');
insert into bestie.places (id, source, source_id, name, lat, lng, status, area, opening_hours) values
  ('00000000-0000-0000-0000-0000000f3e05', 'google', 't3-ref', 'Refresh Place', 25.2, 55.27, 'approved', 'Dubai Marina', '{"mon": "07-21"}');
select pg_temp.check((bestie.sweep_refresh_place(jsonb_build_object('runId', '00000000-0000-0000-0000-0000000f3c08', 'placeId', '00000000-0000-0000-0000-0000000f3e05',
  'lat', 25.9, 'lng', 55.9, 'openingHours', jsonb_build_object('mon', '01-02'), 'closed', false)) ->> 'changed')::int = 0,
  'a refresh with Google''s lat, lng and hours changes nothing');
select pg_temp.check((select lat = 25.2 and lng = 55.27 and opening_hours = '{"mon": "07-21"}'::jsonb from bestie.places where id = '00000000-0000-0000-0000-0000000f3e05'),
  'the position and hours are untouched');
select pg_temp.check((bestie.sweep_refresh_place(jsonb_build_object('runId', '00000000-0000-0000-0000-0000000f3c08', 'placeId', '00000000-0000-0000-0000-0000000f3e05',
  'siteHours', jsonb_build_object('mon', '08-22'), 'closed', false)) ->> 'changed')::int = 1, 'siteHours answers changed 1');
select pg_temp.check((select opening_hours = '{"mon": "08-22"}'::jsonb from bestie.places where id = '00000000-0000-0000-0000-0000000f3e05'), 'hours come from siteHours');
select pg_temp.check((bestie.sweep_refresh_place(jsonb_build_object('runId', '00000000-0000-0000-0000-0000000f3c08', 'placeId', '00000000-0000-0000-0000-0000000f3e05',
  'closed', true)) ->> 'closed')::boolean, 'closed answers closed true');
select pg_temp.check((select status = 'closed' from bestie.places where id = '00000000-0000-0000-0000-0000000f3e05'), 'closed is still applied');

-- Locks
select pg_temp.check(not exists (
  select 1 from (values ('bestie.sweep_run_trusted(uuid)'), ('bestie.remove_trusted_place(uuid, uuid, text, text)'), ('bestie.sweep_add_place(jsonb)'),
    ('bestie.undo_catalogue_run(uuid, uuid)'), ('bestie.sweep_daily()'), ('bestie.sweep_refresh_place(jsonb)')) f(sig)
  where has_function_privilege('anon', f.sig, 'execute') or has_function_privilege('authenticated', f.sig, 'execute')
    or not has_function_privilege('service_role', f.sig, 'execute')), 'only service_role can call the find functions');
rollback;

do $$ begin raise notice 'CATALOGUE GROWTH TESTS PASSED'; end $$;
