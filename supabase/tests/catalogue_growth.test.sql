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

do $$ begin raise notice 'CATALOGUE GROWTH TESTS PASSED'; end $$;
