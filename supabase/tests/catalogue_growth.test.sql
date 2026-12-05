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
]}$j$) = 2, 'a host already on a place or a queued row and confidence under 0.5 are skipped; an http site is kept (2 of 5)');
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
select pg_temp.check(bestie.intake_add('ren', null, null, 'https://knowngym.example.test/x', null, null, null) = 'duplicate', 'a host already on a place is a duplicate');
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
select pg_temp.check((select count(*) = 1 and min(priority) = 1 and min(route) = 'overture' and min(note) = 'Ren likes it'
  from bestie.catalogue_intake where bestie.host_of(website) = 'ovfirst.example.test'), 'on the one Overture row, moved up to priority 1, with the note');
select pg_temp.check(bestie.intake_add('member', '00000000-0000-0000-0000-0000000f2a02', 'Ov First', 'https://ovfirst.example.test', 'Jumeirah', 'move', 'Mine') = 'queued',
  'a Member on the same host answers queued');
select pg_temp.check((select priority = 1 and submitted_by = '00000000-0000-0000-0000-0000000f2a02' and note = 'Ren likes it'
       from bestie.catalogue_intake where overture_id = 'ov-r7-1'), 'a Member on the same host never lowers the priority, and fills only what is empty');
select bestie.intake_add('ren', null, null, 'https://renfirst.example.test/home', 'Jumeirah', null, null);
select pg_temp.check(bestie.intake_upsert_overture($j${"places": [
  {"overtureId": "ov-r7-2", "name": "Ren First", "website": "http://www.renfirst.example.test", "lat": 25.2101, "lng": 55.2501, "category": "yoga_studio", "confidence": 0.9}
]}$j$) = 0, 'R7: an import whose host is on a queued Ren row inserts nothing');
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

-- Locks
select pg_temp.check(not exists (
  select 1 from (values ('bestie.host_of(text)'), ('bestie.normalise_name(text)'), ('bestie.intake_upsert_overture(jsonb)'),
    ('bestie.intake_add(text, uuid, text, text, text, text, text)'), ('bestie.intake_take(uuid, integer)'), ('bestie.intake_match_overture(uuid)'),
    ('bestie.intake_drop(uuid, uuid, text)'), ('bestie.intake_outcome(uuid, text)')) f(sig)
  where has_function_privilege('anon', f.sig, 'execute') or has_function_privilege('authenticated', f.sig, 'execute')
    or not has_function_privilege('service_role', f.sig, 'execute')), 'only service_role can call the queue functions');
rollback;

do $$ begin raise notice 'CATALOGUE GROWTH TESTS PASSED'; end $$;
