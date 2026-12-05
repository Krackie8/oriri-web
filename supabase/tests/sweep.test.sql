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


-- ===== sweep_add_place =====
insert into bestie.catalogue_runs (id, model) values
  ('00000000-0000-0000-0000-00000000e3c1', 'test-model'),
  ('00000000-0000-0000-0000-00000000e3c2', 'test-model'),
  ('00000000-0000-0000-0000-00000000e3c3', 'test-model');
update bestie.catalogue_runs set status = 'done', finished_at = now() where id = '00000000-0000-0000-0000-00000000e3c3';

-- Each find has its own website host: since the growth spec a place is also matched by its site's host.
create or replace function pg_temp.find(p_place text, p_slugs text[], p_run text default '00000000-0000-0000-0000-00000000e3c1') returns jsonb
  language sql as $$
  select jsonb_build_object('runId', p_run, 'placeId', p_place, 'name', 'Find ' || p_place, 'area', 'Marina',
    'website', 'https://' || p_place || '.example.test/', 'sourceUrl', 'https://listing.example.test/' || p_place,
    'lat', 25.08, 'lng', 55.14, 'openingHours', jsonb_build_object('mon', '07-21'),
    'activities', (select jsonb_agg(jsonb_build_object('slug', s, 'priceMinAed', 80, 'priceMaxAed', 120, 'durationMin', 60,
      'priceSource', 'https://example.test/prices')) from unnest(p_slugs) s),
    'signals', jsonb_build_array(jsonb_build_object('kind', 'ambience', 'text', 'Calm room', 'evidenceUrl', 'https://example.test/about')))
$$;

select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-new', '{yoga,sauna}')) = 'added', 'a new place find is added');
select pg_temp.check((select source = 'google' and status = 'pending' and run_id = '00000000-0000-0000-0000-00000000e3c1'
    and last_run_id = run_id and lat is null and lng is null and area = 'Marina' and website = 'https://g-new.example.test/'
    and opening_hours = '{"mon": "07-21"}'::jsonb and fetched_at > now() - interval '1 minute'
  from bestie.places where source_id = 'g-new'), 'the place is stored pending with the run, hours and fetch time, and never Google''s position (growth spec 7)');
select pg_temp.check((select count(*) = 2 and bool_and(pa.status = 'pending' and pa.run_id = '00000000-0000-0000-0000-00000000e3c1'
    and pa.evidence_url = 'https://example.test/prices' and pa.price_min_aed = 80 and pa.duration_min = 60)
  from bestie.place_activities pa join bestie.places p on p.id = pa.place_id where p.source_id = 'g-new'), 'its two activities are pending and tagged');
select pg_temp.check((select count(*) = 1 from bestie.place_signals s join bestie.places p on p.id = s.place_id where p.source_id = 'g-new'), 'its signal is stored');
select pg_temp.check(bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e3c1') = 1, 'the run holds one find');

select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-new', '{yoga,sauna}')) = 'known', 'the same Google ID again is known');
select pg_temp.check((select count(*) = 1 from bestie.places where source_id = 'g-new')
  and bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e3c1') = 1, 'still one row, and the count stays at 1');

select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-unk', '{yoga,nosuchthing}')) = 'unknownActivity', 'an unknown slug is refused');
select pg_temp.check(not exists (select 1 from bestie.places where source_id = 'g-unk'), 'and nothing is stored');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-done', '{yoga}', '00000000-0000-0000-0000-00000000e3c3')) = 'runNotOpen', 'a finished run is not open');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-none', '{yoga}', '00000000-0000-0000-0000-0000000000ff')) = 'runNotOpen', 'a run that does not exist is not open');
select pg_temp.check(not exists (select 1 from bestie.places where source_id in ('g-done', 'g-none')), 'and nothing is stored for either');

-- A place we already have: only the new activities are added, as pending, and they are a find of this run.
insert into bestie.places (id, source, source_id, name, lat, lng, status, area)
  values ('00000000-0000-0000-0000-00000000e3e1', 'google', 'g-appr', 'Approved Studio', 25.2, 55.27, 'approved', 'Marina');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, status)
  select '00000000-0000-0000-0000-00000000e3e1', id, 100, 150, 'approved' from bestie.catalogue_items where slug = 'yoga';
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-appr', '{yoga}', '00000000-0000-0000-0000-00000000e3c2')) = 'known',
  'an approved place with nothing new is known');
select pg_temp.check(bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e3c2') = 0, 'known counts for nothing');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-appr', '{yoga,sauna}', '00000000-0000-0000-0000-00000000e3c2')) = 'added',
  'a new activity on an approved place is added');
select pg_temp.check((select count(*) = 2 from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e3e1')
  and (select pa.status = 'pending' and pa.run_id = '00000000-0000-0000-0000-00000000e3c2' from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
        where pa.place_id = '00000000-0000-0000-0000-00000000e3e1' and ci.slug = 'sauna')
  and (select pa.status = 'approved' and pa.price_min_aed = 100 and pa.run_id is null from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
        where pa.place_id = '00000000-0000-0000-0000-00000000e3e1' and ci.slug = 'yoga'),
  'the new activity is pending and tagged; the approved one is untouched');
select pg_temp.check((select status = 'approved' and run_id is null from bestie.places where id = '00000000-0000-0000-0000-00000000e3e1'), 'the place stays approved');
select pg_temp.check(bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e3c2') = 1, 'the new activity counts as one find');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-appr', '{yoga,sauna}', '00000000-0000-0000-0000-00000000e3c2')) = 'known', 'and posting it again is known');
select pg_temp.check((select last_run_id is null from bestie.places where id = '00000000-0000-0000-0000-00000000e3e1'), 'an approved place''s last_run_id is left alone');

-- The rejected-place return path (DEC-023 section 8).
insert into bestie.places (id, source, source_id, name, lat, lng, status, area, run_id) values
  ('00000000-0000-0000-0000-00000000e3e2', 'google', 'g-badrun', 'Bad Run Studio', 25.2, 55.27, 'rejected', 'Marina', '00000000-0000-0000-0000-00000000e3c3'),
  ('00000000-0000-0000-0000-00000000e3e3', 'google', 'g-closed', 'Closed Studio', 25.2, 55.27, 'rejected', 'Marina', null),
  ('00000000-0000-0000-0000-00000000e3e4', 'google', 'g-other', 'Not Fit Studio', 25.2, 55.27, 'rejected', 'Marina', null),
  ('00000000-0000-0000-0000-00000000e3e5', 'google', 'g-noreview', 'No Review Studio', 25.2, 55.27, 'rejected', 'Marina', null);
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, status)
  select '00000000-0000-0000-0000-00000000e3e2', id, 10, 20, 'rejected' from bestie.catalogue_items where slug = 'yoga';
insert into bestie.catalogue_reviews (target, place_id, decision, reason, decided_by) values
  ('place', '00000000-0000-0000-0000-00000000e3e2', 'rejected', 'other', '00000000-0000-0000-0000-00000000e2a1'),
  ('place', '00000000-0000-0000-0000-00000000e3e2', 'rejected', 'bad_run', '00000000-0000-0000-0000-00000000e2a1'),
  ('place', '00000000-0000-0000-0000-00000000e3e3', 'rejected', 'closed', '00000000-0000-0000-0000-00000000e2a1'),
  ('place', '00000000-0000-0000-0000-00000000e3e4', 'rejected', 'closed', '00000000-0000-0000-0000-00000000e2a1'),
  ('place', '00000000-0000-0000-0000-00000000e3e4', 'rejected', 'not_a_fit', '00000000-0000-0000-0000-00000000e2a1');
insert into bestie.place_signals (place_id, kind, text, evidence_url) values
  ('00000000-0000-0000-0000-00000000e3e2', 'ambience', 'Calm room', 'https://example.test/old');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-badrun', '{yoga}')) = 'added', 'a place rejected as bad_run comes back');
select pg_temp.check((select name = 'Find g-badrun' and website = 'https://g-badrun.example.test/' and source_url = 'https://listing.example.test/g-badrun'
    and opening_hours = '{"mon": "07-21"}'::jsonb from bestie.places where source_id = 'g-badrun'), 'a revived place takes the find''s name, website, links and hours');
select pg_temp.check((select count(*) = 1 from bestie.place_signals where place_id = '00000000-0000-0000-0000-00000000e3e2'), 'a signal it already has is not added twice');
select pg_temp.check((select status = 'pending' and run_id = '00000000-0000-0000-0000-00000000e3c1' and last_run_id = run_id and reviewed_at is null
  from bestie.places where source_id = 'g-badrun'), 'it is pending again and belongs to this run');
select pg_temp.check((select status = 'pending' and price_min_aed = 80 and run_id = '00000000-0000-0000-0000-00000000e3c1'
  from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e3e2'), 'its rejected activity is pending again with the new facts');
select bestie.sweep_add_place(pg_temp.find('g-closed', '{yoga}')) as r_closed \gset
select pg_temp.check(:'r_closed' = 'added' and (select status = 'pending' from bestie.places where source_id = 'g-closed'), 'a place rejected as closed and found again comes back');
select bestie.sweep_add_place(pg_temp.find('g-other', '{yoga}')) as r_other \gset
select pg_temp.check(:'r_other' = 'known' and (select status = 'rejected' from bestie.places where source_id = 'g-other'), 'a place whose latest reason is not_a_fit stays rejected');
select bestie.sweep_add_place(pg_temp.find('g-noreview', '{yoga}')) as r_nr \gset
select pg_temp.check(:'r_nr' = 'known' and (select status = 'rejected' from bestie.places where source_id = 'g-noreview'), 'a rejected place with no review stays rejected');

-- ===== Final review fixes: needs_place slugs only (I-1), a closed place (M-1), a pending place's position (M-3) =====
insert into bestie.catalogue_runs (id, model) values ('00000000-0000-0000-0000-00000000e5c1', 'test-model');
select pg_temp.check(not (select needs_place from bestie.catalogue_items where slug = 'walk'), 'walk needs no place');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-walk', '{yoga,walk}', '00000000-0000-0000-0000-00000000e5c1')) = 'unknownActivity',
  'a find with walk (a slug that needs no place) is unknownActivity');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-pod', '{podcast}', '00000000-0000-0000-0000-00000000e5c1')) = 'unknownActivity',
  'a find with podcast is unknownActivity');
select pg_temp.check(not exists (select 1 from bestie.places where source_id in ('g-walk', 'g-pod')), 'and nothing is stored for either');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-appr', '{walk}', '00000000-0000-0000-0000-00000000e5c1')) = 'unknownActivity'
  and not exists (select 1 from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
    where pa.place_id = '00000000-0000-0000-0000-00000000e3e1' and ci.slug = 'walk'), 'walk on a place we have is refused too, and adds nothing');

insert into bestie.places (id, source, source_id, name, lat, lng, status, area)
  values ('00000000-0000-0000-0000-00000000e5e1', 'google', 'g-shut', 'Shut Studio', 25.2, 55.27, 'closed', 'Marina');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-shut', '{yoga,sauna}', '00000000-0000-0000-0000-00000000e5c1')) = 'known',
  'a find for a closed place is known');
select pg_temp.check(not exists (select 1 from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e5e1')
  and (select status = 'closed' and last_run_id is null from bestie.places where id = '00000000-0000-0000-0000-00000000e5e1')
  and bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e5c1') = 0, 'it adds no activity, stays closed and counts for nothing');

insert into bestie.places (id, source, source_id, name, lat, lng, status, area, run_id, fetched_at)
  values ('00000000-0000-0000-0000-00000000e5e2', 'google', 'g-nopos', 'Lost Position Studio', null, null, 'pending', 'Marina',
    '00000000-0000-0000-0000-00000000e3c3', now() - interval '40 days');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, status, run_id)
  select '00000000-0000-0000-0000-00000000e5e2', id, 80, 120, 'pending', '00000000-0000-0000-0000-00000000e3c3' from bestie.catalogue_items where slug = 'yoga';
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-nopos', '{yoga}', '00000000-0000-0000-0000-00000000e5c1')) = 'known',
  'a pending place with no position and nothing new is known');
select pg_temp.check((select lat is null and lng is null from bestie.places where id = '00000000-0000-0000-0000-00000000e5e2'),
  'without an intake row it takes no position (Google''s is never stored, growth spec 7)');
insert into bestie.catalogue_intake (id, route, priority, name, website, lat, lng, overture_id, state, taken_by_run) values
  ('00000000-0000-0000-0000-00000000e5d1', 'ren', 1, null, 'https://g-nopos.example.test/', 25.08, 55.14, 'ov-g-nopos', 'taken', '00000000-0000-0000-0000-00000000e5c1');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-nopos', '{yoga}', '00000000-0000-0000-0000-00000000e5c1')
  || '{"intakeId": "00000000-0000-0000-0000-00000000e5d1"}') = 'known', 'with an intake row that has a position it is still known');
select pg_temp.check((select lat = 25.08 and lng = 55.14 and overture_id = 'ov-g-nopos' and fetched_at > now() - interval '1 minute' and status = 'pending'
    and run_id = '00000000-0000-0000-0000-00000000e3c3' and name = 'Lost Position Studio'
  from bestie.places where id = '00000000-0000-0000-0000-00000000e5e2'), 'it takes the intake row''s position, Overture id and fetch time, and keeps its run and name');
select pg_temp.check(bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e5c1') = 0, 'getting its position back is not a find');
update bestie.places set lat = 24.9, lng = 55.0, fetched_at = now() - interval '2 days' where id = '00000000-0000-0000-0000-00000000e5e2';
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-nopos', '{yoga}', '00000000-0000-0000-0000-00000000e5c1')) = 'known'
  and (select lat = 24.9 and fetched_at < now() - interval '1 day' from bestie.places where id = '00000000-0000-0000-0000-00000000e5e2'),
  'a pending place that has a position keeps it');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('g-appr', '{yoga}', '00000000-0000-0000-0000-00000000e5c1')) = 'known', 'an approved place is still known');

-- ===== A failed run can be undone (I-3) =====
insert into bestie.catalogue_runs (id, model, status, finished_at, error) values
  ('00000000-0000-0000-0000-00000000e5c2', 'test-model', 'failed', now(), 'The run didn''t finish.'),
  ('00000000-0000-0000-0000-00000000e5c3', 'test-model', 'failed', now(), null);
insert into bestie.places (id, source, source_id, name, lat, lng, status, area, run_id)
  values ('00000000-0000-0000-0000-00000000e5e3', 'google', 'g-failrun', 'Failed Run Studio', 25.2, 55.27, 'pending', 'Marina', '00000000-0000-0000-0000-00000000e5c2');
insert into bestie.content_items (id, catalogue_item_id, source, source_id, title, url, screen, run_id) values
  ('00000000-0000-0000-0000-00000000e5f1', '00000000-0000-0000-0000-00000000e2d1', 'manual', 'sw-c7', 'Failed run passed it', 'https://example.test/g', 'passed', '00000000-0000-0000-0000-00000000e5c2');
select bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e5c2') as undo_failed \gset
select pg_temp.check((:'undo_failed'::jsonb ->> 'result') = 'undone' and (:'undo_failed'::jsonb ->> 'rejected')::int = 1 and (:'undo_failed'::jsonb ->> 'held')::int = 1,
  'a failed run that stopped with an error is undone: its find rejected, its content held');
select pg_temp.check((select status = 'rejected' from bestie.places where id = '00000000-0000-0000-0000-00000000e5e3')
  and (select screen = 'held' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e5f1')
  and (select status = 'undone' and undone_at is not null from bestie.catalogue_runs where id = '00000000-0000-0000-0000-00000000e5c2'), 'and the run is undone');
select pg_temp.check((bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e5c3') ->> 'result') = 'undone',
  'a failed run that read no source (no error) is undone too');

-- The cap: 30 stored finds (20 trusted, 10 pending since the growth spec), then capped.
insert into bestie.catalogue_runs (id, model) values ('00000000-0000-0000-0000-00000000e3c4', 'test-model');
insert into bestie.places (source, source_id, name, lat, lng, status, run_id)
  select 'google', 'cap-' || i, 'Cap ' || i, 25.1, 55.2, case when i <= 20 then 'approved' else 'pending' end,
    '00000000-0000-0000-0000-00000000e3c4' from generate_series(1, 29) i;
insert into bestie.catalogue_reviews (target, place_id, decision, note, run_id, decided_by)
  select 'place', id, 'approved', 'trusted lane', '00000000-0000-0000-0000-00000000e3c4', null from bestie.places
  where run_id = '00000000-0000-0000-0000-00000000e3c4' and status = 'approved';
select pg_temp.check(bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e3c4') = 29
  and bestie.sweep_run_trusted('00000000-0000-0000-0000-00000000e3c4') = 20, 'twenty-nine finds stored, twenty of them trusted');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('cap-30', '{yoga}', '00000000-0000-0000-0000-00000000e3c4')) = 'added', 'the 30th is added');
select pg_temp.check(bestie.sweep_add_place(pg_temp.find('cap-31', '{yoga}', '00000000-0000-0000-0000-00000000e3c4')) = 'capped', 'the 31st is capped');
select pg_temp.check(not exists (select 1 from bestie.places where source_id = 'cap-31'), 'and not stored');

-- ===== sweep_add_event =====
create or replace function pg_temp.event(p_url text, p_run text default '00000000-0000-0000-0000-00000000e3c1', p_place text default null) returns jsonb
  language sql as $$
  select jsonb_build_object('runId', p_run, 'title', 'Sunset market', 'timeNote', 'Evenings', 'endsOn', '2099-01-31',
    'sourceUrl', p_url, 'placeId', p_place, 'pillars', '["meet_up","move"]'::jsonb, 'kind', 'event',
    'energyFit', '["low","steady"]'::jsonb, 'intensity', 2, 'durationMin', 90, 'costAed', 0)
$$;
select pg_temp.check(bestie.sweep_add_event(pg_temp.event('https://events.example.test/1', '00000000-0000-0000-0000-00000000e3c1', '00000000-0000-0000-0000-00000000e3e1')) = 'added', 'an event find is added');
select pg_temp.check((select status = 'pending' and run_id = '00000000-0000-0000-0000-00000000e3c1' and ends_on = date '2099-01-31' and time_note = 'Evenings'
    and pillars = '{meet_up,move}'::bestie.pillar[] and energy_fit = '{low,steady}'::bestie.energy[] and intensity = 2
    and duration_min = 90 and cost_aed = 0 and kind = 'event' and place_id = '00000000-0000-0000-0000-00000000e3e1' and slug is null
  from bestie.catalogue_items where source_url = 'https://events.example.test/1'), 'it is stored pending with every engine field, the run and its venue');
select bestie.sweep_add_event(pg_temp.event('https://events.example.test/1')) as r_ev \gset
select pg_temp.check(:'r_ev' = 'known' and (select count(*) = 1 from bestie.catalogue_items where source_url = 'https://events.example.test/1'), 'the same link again is known, one row');
select pg_temp.check(bestie.sweep_add_event(pg_temp.event('https://events.example.test/2', '00000000-0000-0000-0000-00000000e3c3')) = 'runNotOpen', 'an event on a finished run is refused');
select pg_temp.check(bestie.sweep_add_event(pg_temp.event('https://events.example.test/3', '00000000-0000-0000-0000-00000000e3c4')) = 'capped', 'an event on a full run is capped');
select pg_temp.check((select count(*) = 0 from bestie.catalogue_items where source_url in ('https://events.example.test/2', 'https://events.example.test/3')), 'and neither is stored');
select bestie.sweep_add_event(pg_temp.event('https://events.example.test/4', '00000000-0000-0000-0000-00000000e3c1', '00000000-0000-0000-0000-0000000000aa')) as r_ev4 \gset
select pg_temp.check(:'r_ev4' = 'added' and (select place_id is null from bestie.catalogue_items where source_url = 'https://events.example.test/4'), 'a venue id that is gone just leaves the event unlinked');
select pg_temp.check(bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e3c1') = 5, 'events count toward the run (3 places, 2 events)');

-- ===== The review list hides ended events =====
-- The condition is the one in REVIEW_SQL's events part (catalogueRead.ts); the TS test pins the text.
insert into bestie.catalogue_items (title, pillars, kind, status, source_url, ends_on) values
  ('Ended yesterday', '{meet_up}', 'event', 'pending', 'https://e.example.test/y', (now() at time zone 'Asia/Dubai')::date - 1),
  ('Ends today', '{meet_up}', 'event', 'pending', 'https://e.example.test/t', (now() at time zone 'Asia/Dubai')::date),
  ('No end date', '{meet_up}', 'event', 'pending', 'https://e.example.test/n', null);
select pg_temp.check((select array_agg(ci.title order by ci.title) = array['Ends today', 'No end date']
  from bestie.catalogue_items ci
  where ci.status = 'pending' and ci.title in ('Ended yesterday', 'Ends today', 'No end date')
    and (ci.ends_on is null or ci.ends_on >= (now() at time zone 'Asia/Dubai')::date)), 'a pending event that ended yesterday is hidden; ending today or no end date shows');

-- ===== Who can call the find functions =====
select pg_temp.check(not has_function_privilege('anon', 'bestie.sweep_add_place(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'bestie.sweep_add_place(jsonb)', 'execute')
  and has_function_privilege('service_role', 'bestie.sweep_add_place(jsonb)', 'execute'), 'only service_role can call sweep_add_place');
select pg_temp.check(not has_function_privilege('anon', 'bestie.sweep_add_event(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'bestie.sweep_add_event(jsonb)', 'execute')
  and has_function_privilege('service_role', 'bestie.sweep_add_event(jsonb)', 'execute'), 'only service_role can call sweep_add_event');
select pg_temp.check(not has_function_privilege('anon', 'bestie.sweep_run_finds(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'bestie.sweep_run_finds(uuid)', 'execute')
  and has_function_privilege('service_role', 'bestie.sweep_run_finds(uuid)', 'execute'), 'only service_role can call sweep_run_finds');

-- ===== sweep_refresh_place =====
-- p = { runId, placeId (bestie.places.id), lat, lng, openingHours, closed, prices: [{ slug, priceMinAed, priceMaxAed, durationMin }] }
-- Answers { changed, closed } or { refused: runNotOpen | notApproved }.
insert into bestie.catalogue_runs (id, model) values
  ('00000000-0000-0000-0000-00000000e4c1', 'test-model'),
  ('00000000-0000-0000-0000-00000000e4c3', 'test-model'),
  ('00000000-0000-0000-0000-00000000e4c4', 'test-model'),
  ('00000000-0000-0000-0000-00000000e4c5', 'test-model'),
  ('00000000-0000-0000-0000-00000000e4c6', 'test-model');
update bestie.catalogue_runs set status = 'done', finished_at = now() where id = '00000000-0000-0000-0000-00000000e4c6';
insert into bestie.places (id, source, source_id, name, lat, lng, status, area, opening_hours, fetched_at) values
  ('00000000-0000-0000-0000-00000000e4e1', 'google', 'r-appr', 'Refresh Studio', 25.2, 55.27, 'approved', 'Marina', '{"mon": "07-21"}', now() - interval '10 days'),
  ('00000000-0000-0000-0000-00000000e4e2', 'google', 'r-pend', 'Pending Refresh', 25.2, 55.27, 'pending', 'Marina', '{"mon": "07-21"}', now() - interval '10 days'),
  ('00000000-0000-0000-0000-00000000e4e3', 'google', 'r-rej', 'Rejected Refresh', 25.2, 55.27, 'rejected', 'Marina', null, now() - interval '10 days');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, status)
  select '00000000-0000-0000-0000-00000000e4e1', id, v.mn, v.mx, v.d, v.s
  from (values ('yoga', 100, 150, 60, 'approved'), ('sauna', 50, 80, 45, 'approved'), ('bowl', 10, 20, 30, 'pending')) v(slug, mn, mx, d, s)
  join bestie.catalogue_items ci on ci.slug = v.slug;
-- Since the growth spec (section 7) hours come from siteHours (the venue's site); Google's lat, lng and openingHours
-- are still sent here, to show they are ignored.
create or replace function pg_temp.refresh(p_run text, p_place text, p_closed boolean default false, p_hours jsonb default '{"mon": "07-21"}',
    p_prices jsonb default '[]', p_lat numeric default 25.2, p_lng numeric default 55.27) returns jsonb
  language sql as $$
  select bestie.sweep_refresh_place(jsonb_build_object('runId', p_run, 'placeId', p_place, 'lat', p_lat, 'lng', p_lng,
    'openingHours', '{"sun": "google"}'::jsonb, 'siteHours', p_hours, 'closed', p_closed, 'prices', p_prices))
$$;

-- A new price is logged with its old and new value, and undo puts it back.
select pg_temp.refresh('00000000-0000-0000-0000-00000000e4c1', '00000000-0000-0000-0000-00000000e4e1', false, '{"mon": "07-21"}',
  '[{"slug": "yoga", "priceMinAed": 120, "priceMaxAed": 150, "durationMin": 60}]', 25.3, 55.3) as r1 \gset
select pg_temp.check((:'r1'::jsonb ->> 'changed')::int = 1 and (:'r1'::jsonb ->> 'closed')::boolean = false, 'a changed minimum price answers changed 1, closed false');
select pg_temp.check((select pa.price_min_aed = 120 and pa.price_max_aed = 150 from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
  where pa.place_id = '00000000-0000-0000-0000-00000000e4e1' and ci.slug = 'yoga'), 'the price is updated');
select pg_temp.check((select count(*) = 1 from bestie.catalogue_changes where run_id = '00000000-0000-0000-0000-00000000e4c1'), 'one change is logged for the run');
select pg_temp.check((select field = 'price_min_aed' and old_value = '100'::jsonb and new_value = '120'::jsonb
    and place_id = '00000000-0000-0000-0000-00000000e4e1' and catalogue_item_id = (select id from bestie.catalogue_items where slug = 'yoga')
  from bestie.catalogue_changes where run_id = '00000000-0000-0000-0000-00000000e4c1'), 'it names the field, the activity, the old and the new value');
select pg_temp.check((select lat = 25.2 and lng = 55.27 and fetched_at > now() - interval '1 minute' and last_run_id = '00000000-0000-0000-0000-00000000e4c1'
  from bestie.places where id = '00000000-0000-0000-0000-00000000e4e1'), 'the fetch time is updated, last_run_id is the run, and Google''s position is not taken');
select pg_temp.check((select status = 'approved' and run_id is null from bestie.places where id = '00000000-0000-0000-0000-00000000e4e1'), 'the place stays approved and keeps its own run');
update bestie.catalogue_runs set status = 'done', finished_at = now() where id = '00000000-0000-0000-0000-00000000e4c1';
select bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e4c1') as undo_r \gset
select pg_temp.check((:'undo_r'::jsonb ->> 'result') = 'undone' and (:'undo_r'::jsonb ->> 'restored')::int = 1 and jsonb_array_length(:'undo_r'::jsonb -> 'skipped') = 0,
  'undo restores the one change');
select pg_temp.check((select pa.price_min_aed = 100 from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
  where pa.place_id = '00000000-0000-0000-0000-00000000e4e1' and ci.slug = 'yoga'), 'undo puts the old price back');

-- An unchanged refresh logs nothing but bumps fetched_at (and leaves last_run_id alone).
update bestie.places set fetched_at = now() - interval '10 days', lat = 25.2, lng = 55.27, last_run_id = null where id = '00000000-0000-0000-0000-00000000e4e1';
select pg_temp.check((pg_temp.refresh('00000000-0000-0000-0000-00000000e4c3', '00000000-0000-0000-0000-00000000e4e1', false, '{"mon": "07-21"}',
  '[{"slug": "yoga", "priceMinAed": 100, "priceMaxAed": 150, "durationMin": 60}]') ->> 'changed')::int = 0, 'nothing changed answers changed 0');
select pg_temp.check((select count(*) = 0 from bestie.catalogue_changes where run_id = '00000000-0000-0000-0000-00000000e4c3'), 'and logs nothing');
select pg_temp.check((select fetched_at > now() - interval '1 minute' and last_run_id is null from bestie.places where id = '00000000-0000-0000-0000-00000000e4e1'),
  'but the fetch time is bumped and last_run_id is not set');

-- Hours, the other price bound and the minutes are logged one row per field; the position is not.
select pg_temp.check((pg_temp.refresh('00000000-0000-0000-0000-00000000e4c5', '00000000-0000-0000-0000-00000000e4e1', false, '{"mon": "08-22"}',
  '[{"slug": "yoga", "priceMinAed": 100, "priceMaxAed": 170, "durationMin": 75}]', 25.4, 55.4) ->> 'changed')::int = 3, 'hours, max price and minutes answer changed 3');
select pg_temp.check((select array_agg(field order by field) = array['duration_min', 'opening_hours', 'price_max_aed']
  from bestie.catalogue_changes where run_id = '00000000-0000-0000-0000-00000000e4c5'), 'one row per changed field, none for the position');
select pg_temp.check((select old_value = '{"mon": "07-21"}'::jsonb and new_value = '{"mon": "08-22"}'::jsonb
  from bestie.catalogue_changes where run_id = '00000000-0000-0000-0000-00000000e4c5' and field = 'opening_hours'), 'the hours log old and new');
select pg_temp.check((select old_value = '150'::jsonb and new_value = '170'::jsonb from bestie.catalogue_changes where run_id = '00000000-0000-0000-0000-00000000e4c5' and field = 'price_max_aed')
  and (select old_value = '60'::jsonb and new_value = '75'::jsonb from bestie.catalogue_changes where run_id = '00000000-0000-0000-0000-00000000e4c5' and field = 'duration_min'),
  'the price bound and minutes log old and new');
select pg_temp.check((select lat = 25.2 and lng = 55.27 and last_run_id = '00000000-0000-0000-0000-00000000e4c5' from bestie.places where id = '00000000-0000-0000-0000-00000000e4e1'),
  'Google''s position (25.4, 55.4) is never stored');

-- No hours from the site keeps the hours we have; a slug the place has no approved activity for is ignored (nothing added, pending left alone).
select pg_temp.check((pg_temp.refresh('00000000-0000-0000-0000-00000000e4c5', '00000000-0000-0000-0000-00000000e4e1', false, 'null',
  '[{"slug": "nosuchthing", "priceMinAed": 1, "priceMaxAed": 2}, {"slug": "bowl", "priceMinAed": 1, "priceMaxAed": 2}, {"slug": "mindfulness-walk", "priceMinAed": 1, "priceMaxAed": 2}]', 25.4, 55.4) ->> 'changed')::int = 0,
  'null hours, an unknown slug and a pending activity change nothing');
select pg_temp.check((select opening_hours = '{"mon": "08-22"}'::jsonb from bestie.places where id = '00000000-0000-0000-0000-00000000e4e1'), 'the hours are kept');
select pg_temp.check((select count(*) = 3 and bool_or(price_min_aed = 10 and status = 'pending') from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e4e1'),
  'no activity was added and the pending one is untouched');

-- Closed for good: status becomes closed and is logged; the place then can't be refreshed.
select pg_temp.refresh('00000000-0000-0000-0000-00000000e4c4', '00000000-0000-0000-0000-00000000e4e1', true, '{"mon": "08-22"}', '[]', 25.4, 55.4) as r_closed \gset
select pg_temp.check((:'r_closed'::jsonb ->> 'closed')::boolean = true and (:'r_closed'::jsonb ->> 'changed')::int = 1, 'closed answers closed true, changed 1');
select pg_temp.check((select status = 'closed' from bestie.places where id = '00000000-0000-0000-0000-00000000e4e1'), 'the place is closed');
select pg_temp.check((select field = 'status' and old_value = '"approved"'::jsonb and new_value = '"closed"'::jsonb from bestie.catalogue_changes where run_id = '00000000-0000-0000-0000-00000000e4c4'),
  'the status change is logged');
select pg_temp.check(pg_temp.refresh('00000000-0000-0000-0000-00000000e4c4', '00000000-0000-0000-0000-00000000e4e1') = '{"refused": "notApproved"}'::jsonb, 'a closed place is notApproved');

-- Pending and rejected places are never changed.
select fetched_at as pend_fetched from bestie.places where id = '00000000-0000-0000-0000-00000000e4e2' \gset
select pg_temp.check(pg_temp.refresh('00000000-0000-0000-0000-00000000e4c5', '00000000-0000-0000-0000-00000000e4e2', true, '{"mon": "01-02"}', '[]', 25.9, 55.9) = '{"refused": "notApproved"}'::jsonb, 'a pending place is notApproved');
select pg_temp.check(pg_temp.refresh('00000000-0000-0000-0000-00000000e4c5', '00000000-0000-0000-0000-00000000e4e3', true) = '{"refused": "notApproved"}'::jsonb, 'a rejected place is notApproved');
select pg_temp.check(pg_temp.refresh('00000000-0000-0000-0000-00000000e4c5', '00000000-0000-0000-0000-0000000000ee') = '{"refused": "notApproved"}'::jsonb, 'a place that does not exist is notApproved');
select pg_temp.check((select status = 'pending' and lat = 25.2 and opening_hours = '{"mon": "07-21"}'::jsonb and fetched_at = :'pend_fetched' from bestie.places where id = '00000000-0000-0000-0000-00000000e4e2')
  and (select status = 'rejected' and lat = 25.2 from bestie.places where id = '00000000-0000-0000-0000-00000000e4e3'), 'and neither was written');

-- A finished or missing run refuses and writes nothing.
select count(*) as changes_before from bestie.catalogue_changes \gset
select pg_temp.check(pg_temp.refresh('00000000-0000-0000-0000-00000000e4c6', '00000000-0000-0000-0000-00000000e4e1') = '{"refused": "runNotOpen"}'::jsonb, 'a finished run is runNotOpen');
select pg_temp.check(pg_temp.refresh('00000000-0000-0000-0000-0000000000ff', '00000000-0000-0000-0000-00000000e4e1') = '{"refused": "runNotOpen"}'::jsonb, 'a missing run is runNotOpen');
select pg_temp.check((select count(*) = :changes_before from bestie.catalogue_changes), 'and nothing is logged');
select pg_temp.check(bestie.sweep_run_finds('00000000-0000-0000-0000-00000000e4c5') = 0, 'a refresh never counts toward a run''s finds');

-- Undo restores every field a refresh logs: the closure (status), then hours, the price maximum alone and the minutes.
update bestie.catalogue_runs set status = 'done', finished_at = now() where id = '00000000-0000-0000-0000-00000000e4c4';
select bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e4c4') as undo_closed \gset
select pg_temp.check((:'undo_closed'::jsonb ->> 'result') = 'undone' and (:'undo_closed'::jsonb ->> 'restored')::int = 1, 'undoing the closed refresh restores 1');
select pg_temp.check((select status = 'approved' from bestie.places where id = '00000000-0000-0000-0000-00000000e4e1'), 'and the place is approved again');
update bestie.catalogue_runs set status = 'done', finished_at = now() where id = '00000000-0000-0000-0000-00000000e4c5';
select bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e2a1', '00000000-0000-0000-0000-00000000e4c5') as undo_fields \gset
select pg_temp.check((:'undo_fields'::jsonb ->> 'restored')::int = 3 and jsonb_array_length(:'undo_fields'::jsonb -> 'skipped') = 0, 'undoing the hours, max price and minutes restores 3, skips none');
select pg_temp.check((select opening_hours = '{"mon": "07-21"}'::jsonb from bestie.places where id = '00000000-0000-0000-0000-00000000e4e1'), 'the hours are back');
select pg_temp.check((select pa.price_max_aed = 150 and pa.price_min_aed = 100 and pa.duration_min = 60
  from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
  where pa.place_id = '00000000-0000-0000-0000-00000000e4e1' and ci.slug = 'yoga'), 'the price maximum (alone) and the minutes are back');

select pg_temp.check(not has_function_privilege('anon', 'bestie.sweep_refresh_place(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'bestie.sweep_refresh_place(jsonb)', 'execute')
  and has_function_privilege('service_role', 'bestie.sweep_refresh_place(jsonb)', 'execute'), 'only service_role can call sweep_refresh_place');

do $$ begin raise notice 'SWEEP TESTS PASSED'; end $$;
