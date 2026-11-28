-- Saturday sweep step 2: coordinates optional when approved, new Google kinds, undo holds content, sweep_daily.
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

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000e2a1', 'sw@example.test');
set role service_role;

-- ===== Approved places without coordinates =====
insert into bestie.places (id, source, source_id, name, lat, lng, status, area)
  values ('00000000-0000-0000-0000-00000000e2e1', 'google', 'sw-1', 'No Coords Studio', null, null, 'approved', 'Marina');
select pg_temp.check((select status = 'approved' and lat is null from bestie.places where id = '00000000-0000-0000-0000-00000000e2e1'),
  'an approved place with null lat/lng is stored');

-- ===== Google kinds =====
select pg_temp.check(bestie.reserve_google_calls('search', 1, 4000), 'search is a known kind');
select pg_temp.check(bestie.reserve_google_calls('refresh', 1, 4000), 'refresh is a known kind');
select pg_temp.raises($q$select bestie.reserve_google_calls('street', 1, 10)$q$, '23514', 'an unknown kind is still refused');

-- ===== Undo holds the run's content =====
insert into bestie.catalogue_runs (id, model, status, finished_at)
  values ('00000000-0000-0000-0000-00000000e2c1', 'test-model', 'done', now());
insert into bestie.catalogue_items (id, title, pillars, kind, status)
  values ('00000000-0000-0000-0000-00000000e2d1', 'Sweep item', '{meet_up}', 'event', 'approved');
insert into bestie.content_items (id, catalogue_item_id, source, source_id, title, url, screen, run_id) values
  ('00000000-0000-0000-0000-00000000e2f1', '00000000-0000-0000-0000-00000000e2d1', 'manual', 'sw-c1', 'Passed', 'https://example.test/a', 'passed', '00000000-0000-0000-0000-00000000e2c1'),
  ('00000000-0000-0000-0000-00000000e2f2', '00000000-0000-0000-0000-00000000e2d1', 'manual', 'sw-c2', 'Held', 'https://example.test/b', 'held', '00000000-0000-0000-0000-00000000e2c1'),
  ('00000000-0000-0000-0000-00000000e2f3', '00000000-0000-0000-0000-00000000e2d1', 'manual', 'sw-c3', 'Other run', 'https://example.test/c', 'passed', null);
select count(*) as reviews_before from bestie.catalogue_reviews \gset
select bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e2c1') as undo_result \gset
select pg_temp.check((:'undo_result'::jsonb ->> 'result') = 'undone' and (:'undo_result'::jsonb ->> 'held')::int = 1, 'undo reports held = 1');
select pg_temp.check((select screen = 'held' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e2f1'), 'the passed item is held again');
select pg_temp.check((select screen = 'passed' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e2f3'), 'content from no run is untouched');
select pg_temp.check((select count(*) from bestie.catalogue_reviews) = :reviews_before, 'holding content writes no review row');
select pg_temp.check((bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e2c1') ->> 'held')::int = 0,
  'a second undo answers held = 0');

-- A person's decision on content survives the undo; so does a skip when a restore would break a check.
insert into bestie.catalogue_runs (id, model, status, finished_at)
  values ('00000000-0000-0000-0000-00000000e2c4', 'test-model', 'done', now());
insert into bestie.content_items (id, catalogue_item_id, source, source_id, title, url, screen, run_id) values
  ('00000000-0000-0000-0000-00000000e2f4', '00000000-0000-0000-0000-00000000e2d1', 'manual', 'sw-c4', 'Released by hand', 'https://example.test/d', 'held', '00000000-0000-0000-0000-00000000e2c4'),
  ('00000000-0000-0000-0000-00000000e2f5', '00000000-0000-0000-0000-00000000e2d1', 'manual', 'sw-c5', 'Removed by hand', 'https://example.test/e', 'held', '00000000-0000-0000-0000-00000000e2c4'),
  ('00000000-0000-0000-0000-00000000e2f6', '00000000-0000-0000-0000-00000000e2d1', 'manual', 'sw-c6', 'Run passed it', 'https://example.test/f', 'passed', '00000000-0000-0000-0000-00000000e2c4');
select pg_temp.check(bestie.decide_content('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e2f4', 'released', null) = 'decided', 'a person releases a held item');
select pg_temp.check(bestie.decide_content('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e2f5', 'removed', null) = 'decided', 'a person removes a held item');
insert into bestie.places (id, source, source_id, name, lat, lng, status, area)
  values ('00000000-0000-0000-0000-00000000e2e5', 'manual', 'sw-5', 'Price Studio', 25.2, 55.27, 'approved', 'Marina');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, status, run_id)
  select '00000000-0000-0000-0000-00000000e2e5', id, 100, 150, 'approved', '00000000-0000-0000-0000-00000000e2c4'
  from bestie.catalogue_items where slug = 'yoga';
insert into bestie.catalogue_changes (run_id, place_id, catalogue_item_id, field, old_value, new_value)
  select '00000000-0000-0000-0000-00000000e2c4', '00000000-0000-0000-0000-00000000e2e5', id, 'price_min_aed', '500', '100'
  from bestie.catalogue_items where slug = 'yoga';
select bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e2c4') as undo2 \gset
select pg_temp.check((:'undo2'::jsonb ->> 'result') = 'undone' and (:'undo2'::jsonb ->> 'held')::int = 1, 'held counts only what the run itself passed');
select pg_temp.check((select screen = 'passed' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e2f4'), 'content released by hand stays passed');
select pg_temp.check((select screen = 'removed' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e2f5'), 'content removed by hand stays removed');
select pg_temp.check((select screen = 'held' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e2f6'), 'content the run passed is held again');
select pg_temp.check(jsonb_array_length(:'undo2'::jsonb -> 'skipped') = 1 and (:'undo2'::jsonb -> 'skipped' -> 0 ->> 'field') = 'price_min_aed'
  and (select price_min_aed = 100 from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e2e5'),
  'a price restore that would break a check is skipped and the undo still returns undone');

-- ===== sweep_daily =====
insert into bestie.places (id, source, source_id, name, lat, lng, status, area, fetched_at) values
  ('00000000-0000-0000-0000-00000000e2e2', 'google', 'sw-2', 'Old Google', 25.2, 55.27, 'approved', 'Marina', now() - interval '31 days'),
  ('00000000-0000-0000-0000-00000000e2e3', 'google', 'sw-3', 'Fresh Google', 25.2, 55.27, 'approved', 'Marina', now() - interval '29 days'),
  ('00000000-0000-0000-0000-00000000e2e4', 'manual', 'sw-4', 'Old Manual', 25.2, 55.27, 'approved', 'Marina', now() - interval '90 days');
insert into bestie.catalogue_runs (id, model, started_at) values
  ('00000000-0000-0000-0000-00000000e2c2', 'test-model', now() - interval '7 hours'),
  ('00000000-0000-0000-0000-00000000e2c3', 'test-model', now() - interval '1 hour');
select bestie.sweep_daily() as sw \gset
select pg_temp.check((:'sw'::jsonb ->> 'cleared')::int = 1 and (:'sw'::jsonb ->> 'closedRuns')::int = 1, 'it reports cleared 1, closedRuns 1');
select pg_temp.check((select status = 'approved' and lat is null and lng is null from bestie.places where id = '00000000-0000-0000-0000-00000000e2e2'),
  'a 31-day-old Google place keeps its status and loses its coordinates');
select pg_temp.check((select lat is not null from bestie.places where id = '00000000-0000-0000-0000-00000000e2e3'), 'a 29-day-old Google place is untouched');
select pg_temp.check((select lat is not null from bestie.places where id = '00000000-0000-0000-0000-00000000e2e4'), 'a manual place is untouched');
select pg_temp.check((select status = 'failed' and error = 'The run didn''t finish.' and finished_at is not null
  from bestie.catalogue_runs where id = '00000000-0000-0000-0000-00000000e2c2'), 'a run 7 hours old becomes failed');
select pg_temp.check((select status = 'running' from bestie.catalogue_runs where id = '00000000-0000-0000-0000-00000000e2c3'), 'a run 1 hour old keeps running');
select pg_temp.check((bestie.sweep_daily() ->> 'cleared')::int = 0, 'a second sweep clears nothing');

-- ===== Who can call =====
select pg_temp.check(not has_function_privilege('anon', 'bestie.sweep_daily()', 'execute'), 'anon cannot call sweep_daily');
select pg_temp.check(not has_function_privilege('authenticated', 'bestie.sweep_daily()', 'execute'), 'authenticated cannot call sweep_daily');
select pg_temp.check(has_function_privilege('service_role', 'bestie.sweep_daily()', 'execute'), 'service_role can call sweep_daily');

do $$ begin raise notice 'SWEEP TESTS PASSED'; end $$;
