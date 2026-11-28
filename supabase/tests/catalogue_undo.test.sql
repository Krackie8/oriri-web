-- Catalogue review step 2: decision groups, undone rows, undo_catalogue_decision, the Google count.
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

-- Fixtures: two admins, two runs, places with two pending activities each.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000e1a1', 'ua@example.test'),
  ('00000000-0000-0000-0000-00000000e1a2', 'ub@example.test');
set role service_role;
insert into bestie.catalogue_runs (id, model) values
  ('00000000-0000-0000-0000-00000000e1c1', 'test-model'),
  ('00000000-0000-0000-0000-00000000e1c2', 'test-model');
insert into bestie.places (id, source, source_id, name, lat, lng, area, run_id)
  select p.id, 'manual', 'u-' || p.n, 'Undo Studio ' || p.n, 25.2, 55.27, 'Jumeirah',
         case when p.n = 6 then '00000000-0000-0000-0000-00000000e1c2'::uuid else '00000000-0000-0000-0000-00000000e1c1'::uuid end
  from (values (1, '00000000-0000-0000-0000-00000000e1e1'::uuid), (2, '00000000-0000-0000-0000-00000000e1e2'::uuid),
               (4, '00000000-0000-0000-0000-00000000e1e4'::uuid), (5, '00000000-0000-0000-0000-00000000e1e5'::uuid),
               (6, '00000000-0000-0000-0000-00000000e1e6'::uuid), (7, '00000000-0000-0000-0000-00000000e1e7'::uuid),
               (9, '00000000-0000-0000-0000-00000000e1e9'::uuid),
               (10, '00000000-0000-0000-0000-00000000e1ea'::uuid), (11, '00000000-0000-0000-0000-00000000e1eb'::uuid),
               (12, '00000000-0000-0000-0000-00000000e1ec'::uuid)) p(n, id);
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, run_id)
  select p.id, i.id, 100, 150,
         case when p.id = '00000000-0000-0000-0000-00000000e1e6' then '00000000-0000-0000-0000-00000000e1c2'::uuid else '00000000-0000-0000-0000-00000000e1c1'::uuid end
  from (values ('00000000-0000-0000-0000-00000000e1e1'::uuid), ('00000000-0000-0000-0000-00000000e1e2'::uuid),
               ('00000000-0000-0000-0000-00000000e1e4'::uuid), ('00000000-0000-0000-0000-00000000e1e6'::uuid),
               ('00000000-0000-0000-0000-00000000e1e9'::uuid), ('00000000-0000-0000-0000-00000000e1ea'::uuid),
               ('00000000-0000-0000-0000-00000000e1eb'::uuid), ('00000000-0000-0000-0000-00000000e1ec'::uuid)) p(id)
  cross join bestie.catalogue_items i where i.slug in ('reformer', 'yoga');
insert into bestie.catalogue_items (id, title, pillars, kind, status, run_id) values
  ('00000000-0000-0000-0000-00000000e1d1', 'Undo event', '{meet_up}', 'event', 'pending', '00000000-0000-0000-0000-00000000e1c1');
insert into bestie.content_items (id, catalogue_item_id, source, source_id, title, url)
  select c.id, i.id, 'manual', c.sid, 'A video', 'https://example.test/v'
  from (values ('00000000-0000-0000-0000-00000000e1f1'::uuid, 'u-c1'), ('00000000-0000-0000-0000-00000000e1f2'::uuid, 'u-c2')) c(id, sid)
  cross join bestie.catalogue_items i where i.slug = 'yoga';
select id as reformer from bestie.catalogue_items where slug = 'reformer' \gset
select id as yoga from bestie.catalogue_items where slug = 'yoga' \gset
select id as runclub from bestie.catalogue_items where slug = 'runclub' \gset

-- ===== Decision groups =====
select pg_temp.check(bestie.decide_place('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1e1', 'approved', null, null,
  jsonb_build_array(jsonb_build_object('catalogue_item_id', :'reformer', 'approve', true), jsonb_build_object('catalogue_item_id', :'yoga', 'approve', true)), null) = 'decided',
  'e1e1 approved with two activities');
select pg_temp.check((select count(*) = 3 and count(distinct decision_group) = 1 and bool_and(decision_group is not null)
  from bestie.catalogue_reviews where place_id = '00000000-0000-0000-0000-00000000e1e1'), 'decide_place writes 3 rows sharing one non-null group');
select pg_temp.check(bestie.decide_place('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1e2', 'edited_approved', null, null,
  jsonb_build_array(jsonb_build_object('catalogue_item_id', :'reformer', 'approve', true, 'price_min_aed', 90, 'price_max_aed', 140), jsonb_build_object('catalogue_item_id', :'yoga', 'approve', true)),
  '{"name": "Renamed Studio"}') = 'decided', 'e1e2 edited_approved');
select pg_temp.check((select count(distinct decision_group) = 2 from bestie.catalogue_reviews
  where place_id in ('00000000-0000-0000-0000-00000000e1e1', '00000000-0000-0000-0000-00000000e1e2') and target = 'place'), 'two separate calls get different groups');

-- Check shapes.
select pg_temp.raises($q$insert into bestie.catalogue_reviews (target, place_id, decision) values ('place', '00000000-0000-0000-0000-00000000e1e1', 'undone')$q$,
  '23514', 'an undone row without undoes is refused');
select pg_temp.raises($q$insert into bestie.catalogue_reviews (target, place_id, decision, undoes)
  select 'place', '00000000-0000-0000-0000-00000000e1e1', 'approved', min(id) from bestie.catalogue_reviews$q$, '23514', 'undoes on an approved row is refused');
reset role;
select pg_temp.raises($q$update bestie.catalogue_reviews set note = 'x' where place_id = '00000000-0000-0000-0000-00000000e1e1'$q$, 'P0001', 'append-only still holds');
set role service_role;

-- ===== Undo an approved place =====
-- Refusals first; each writes nothing.
select count(*) as before_n from bestie.catalogue_reviews \gset
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a2', 'place', '00000000-0000-0000-0000-00000000e1e1', null, null) = 'notYours',
  'another admin gets notYours');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place', '00000000-0000-0000-0000-00000000e1e7', null, null) = 'notFound',
  'a target with no decision gets notFound');
select pg_temp.check((select count(*) from bestie.catalogue_reviews) = :before_n, 'refusals write nothing');

select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place', '00000000-0000-0000-0000-00000000e1e1', null, null) = 'undone',
  'undoing an approved place returns undone');
select pg_temp.check((select count(*) = 3 and bool_and(u.undoes = r.id) and bool_and(u.target = r.target and u.place_id = r.place_id
    and u.catalogue_item_id is not distinct from r.catalogue_item_id and u.run_id = r.run_id)
  from bestie.catalogue_reviews u join bestie.catalogue_reviews r on r.id = u.undoes
  where u.decision = 'undone' and u.place_id = '00000000-0000-0000-0000-00000000e1e1'), 'three undone rows, each pointing at the row it takes back');
select pg_temp.check((select status = 'pending' and approved_at is null and approved_by is null and reviewed_at is null and reviewed_by is null
  from bestie.places where id = '00000000-0000-0000-0000-00000000e1e1'), 'the place is pending again with approval and review cleared');
select pg_temp.check((select count(*) = 2 and bool_and(status = 'pending') from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e1e1'),
  'both activities are pending again');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place', '00000000-0000-0000-0000-00000000e1e1', null, null) = 'alreadyUndone',
  'the same call again returns alreadyUndone');
select count(*) as before_n from bestie.catalogue_reviews \gset
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a2', 'place', '00000000-0000-0000-0000-00000000e1e1', null, null) = 'alreadyUndone'
  and (select count(*) from bestie.catalogue_reviews) = :before_n, 'alreadyUndone is checked before notYours and writes nothing');

-- ===== Undo an edited_approved place =====
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place', '00000000-0000-0000-0000-00000000e1e2', null, null) = 'undone',
  'undoing an edited_approved place returns undone');
select pg_temp.check((select name = 'Undo Studio 2' and status = 'pending' from bestie.places where id = '00000000-0000-0000-0000-00000000e1e2'), 'the place name is put back');
select pg_temp.check((select price_min_aed = 100 and price_max_aed = 150 and status = 'pending' from bestie.place_activities
  where place_id = '00000000-0000-0000-0000-00000000e1e2' and catalogue_item_id = :'reformer'), 'the edited activity prices are put back');

-- ===== changedSince =====
select pg_temp.check(bestie.decide_place('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1e4', 'edited_approved', null, null,
  jsonb_build_array(jsonb_build_object('catalogue_item_id', :'reformer', 'approve', true), jsonb_build_object('catalogue_item_id', :'yoga', 'approve', true)),
  '{"name": "Edited Four"}') = 'decided', 'e1e4 edited_approved');
update bestie.places set name = 'Changed Later' where id = '00000000-0000-0000-0000-00000000e1e4';
select count(*) as before_n from bestie.catalogue_reviews \gset
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place', '00000000-0000-0000-0000-00000000e1e4', null, null) = 'changedSince',
  'a place renamed after an edited approve gets changedSince');
select pg_temp.check((select count(*) from bestie.catalogue_reviews) = :before_n
  and (select status = 'approved' and name = 'Changed Later' from bestie.places where id = '00000000-0000-0000-0000-00000000e1e4'), 'changedSince writes and changes nothing');

-- ===== tooLate =====
insert into bestie.catalogue_reviews (target, place_id, decision, run_id, decided_by, decided_at, decision_group)
  values ('place', '00000000-0000-0000-0000-00000000e1e5', 'approved', '00000000-0000-0000-0000-00000000e1c1',
          '00000000-0000-0000-0000-00000000e1a1', now() - interval '3 minutes', gen_random_uuid());
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place', '00000000-0000-0000-0000-00000000e1e5', null, null) = 'tooLate',
  'a decision three minutes old gets tooLate');
select pg_temp.check((select count(*) = 1 from bestie.catalogue_reviews where place_id = '00000000-0000-0000-0000-00000000e1e5'), 'tooLate writes nothing');

-- ===== bad_run rows are never picked =====
update bestie.catalogue_runs set status = 'done', finished_at = now() where id = '00000000-0000-0000-0000-00000000e1c2';
select pg_temp.check((bestie.undo_catalogue_run('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1c2')) ->> 'result' = 'undone', 'run e1c2 undone');
select pg_temp.check((select count(*) >= 1 from bestie.catalogue_reviews where place_id = '00000000-0000-0000-0000-00000000e1e6' and reason = 'bad_run'), 'the run wrote a bad_run rejection');
select count(*) as before_n from bestie.catalogue_reviews \gset
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place', '00000000-0000-0000-0000-00000000e1e6', null, null) = 'notFound',
  'a bad_run rejection is never undone: notFound');
select pg_temp.check((select count(*) from bestie.catalogue_reviews) = :before_n, 'the bad_run refusal writes nothing');

-- ===== Undo one activity: the place keeps the review of its latest remaining decision =====
select pg_temp.check(bestie.decide_place('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1e9', 'approved', null, null,
  jsonb_build_array(jsonb_build_object('catalogue_item_id', :'reformer', 'approve', true), jsonb_build_object('catalogue_item_id', :'yoga', 'approve', false)), null) = 'decided',
  'e1e9 approved, one activity unticked');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, run_id)
  values ('00000000-0000-0000-0000-00000000e1e9', :'runclub', 50, 60, '00000000-0000-0000-0000-00000000e1c1');
select pg_temp.check(bestie.decide_place_activity('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1e9', :'runclub', 'approved', null, null, null) = 'decided',
  'a new activity at the approved place is approved');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place_activity', '00000000-0000-0000-0000-00000000e1e9', :'runclub', null) = 'undone',
  'undoing the activity returns undone');
select pg_temp.check((select status = 'pending' from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e1e9' and catalogue_item_id = :'runclub'),
  'the activity is pending again');
select pg_temp.check((select p.status = 'approved' and p.reviewed_at = r.decided_at and p.reviewed_by = r.decided_by
  from bestie.places p, bestie.catalogue_reviews r
  where p.id = '00000000-0000-0000-0000-00000000e1e9' and r.id = (select min(id) from bestie.catalogue_reviews where place_id = '00000000-0000-0000-0000-00000000e1e9')),
  'the place review fields are those of the latest remaining decision');

-- ===== An activity decided inside a place decision escalates to the whole group =====
select pg_temp.check(bestie.decide_place('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1ea', 'approved', null, null,
  jsonb_build_array(jsonb_build_object('catalogue_item_id', :'reformer', 'approve', true), jsonb_build_object('catalogue_item_id', :'yoga', 'approve', true)), null) = 'decided',
  'e1ea approved');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place_activity', '00000000-0000-0000-0000-00000000e1ea', :'reformer', null) = 'undone',
  'undoing one activity of an approved-place group returns undone');
select pg_temp.check((select status = 'pending' and approved_at is null and reviewed_at is null from bestie.places where id = '00000000-0000-0000-0000-00000000e1ea'), 'the place is pending again');
select pg_temp.check((select count(*) = 2 and bool_and(status = 'pending') from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e1ea'), 'all its activities are pending again');
select pg_temp.check((select count(*) = 3 and bool_and(u.undoes = r.id) from bestie.catalogue_reviews u join bestie.catalogue_reviews r on r.id = u.undoes
  where u.decision = 'undone' and u.place_id = '00000000-0000-0000-0000-00000000e1ea'), 'one undone row per group row');

select pg_temp.check(bestie.decide_place('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1eb', 'rejected', 'closed', null, null, null) = 'decided', 'e1eb rejected');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place_activity', '00000000-0000-0000-0000-00000000e1eb', :'yoga', null) = 'undone',
  'undoing one activity of a rejected-place group returns undone');
select pg_temp.check((select status = 'pending' from bestie.places where id = '00000000-0000-0000-0000-00000000e1eb'), 'the rejected place is pending again');
select pg_temp.check((select count(*) = 2 and bool_and(status = 'pending') from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e1eb'), 'its activities are pending again');
select pg_temp.check((select count(*) = 3 from bestie.catalogue_reviews where decision = 'undone' and place_id = '00000000-0000-0000-0000-00000000e1eb'), 'one undone row per group row (rejected)');

-- Undoing a rejected place directly.
select pg_temp.check(bestie.decide_place('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1ec', 'rejected', 'too_far', null, null, null) = 'decided', 'e1ec rejected');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'place', '00000000-0000-0000-0000-00000000e1ec', null, null) = 'undone', 'undoing a rejected place');
select pg_temp.check((select status = 'pending' and reviewed_at is null from bestie.places where id = '00000000-0000-0000-0000-00000000e1ec')
  and (select count(*) = 2 and bool_and(status = 'pending') from bestie.place_activities where place_id = '00000000-0000-0000-0000-00000000e1ec'), 'the place and its activities are pending again');

-- ===== Events and content =====
select pg_temp.check(bestie.decide_event('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1d1', 'rejected', 'not_a_fit', null, null) = 'decided', 'event rejected');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'event', null, '00000000-0000-0000-0000-00000000e1d1', null) = 'undone', 'undoing a rejected event');
select pg_temp.check((select status = 'pending' from bestie.catalogue_items where id = '00000000-0000-0000-0000-00000000e1d1'), 'the event is pending again');

select pg_temp.check(bestie.decide_content('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1f1', 'released', null) = 'decided', 'content released');
select pg_temp.check((select screen = 'passed' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e1f1'), 'released content is passed');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'content', null, null, '00000000-0000-0000-0000-00000000e1f1') = 'undone', 'undoing a release');
select pg_temp.check((select screen = 'held' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e1f1'), 'the content is held again');
select pg_temp.check(bestie.decide_content('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1f2', 'removed', null) = 'decided', 'content removed');
select pg_temp.check(bestie.undo_catalogue_decision('00000000-0000-0000-0000-00000000e1a1', 'content', null, null, '00000000-0000-0000-0000-00000000e1f2') = 'undone', 'undoing a removal');
select pg_temp.check((select screen = 'held' from bestie.content_items where id = '00000000-0000-0000-0000-00000000e1f2'), 'removed content is held again');

-- ===== The Google count =====
select pg_temp.check(bestie.reserve_google_calls('photo', 3, 900), 'a first reservation succeeds');
select pg_temp.check((select calls = 3 from bestie.google_usage where kind = 'photo' and month = date_trunc('month', now() at time zone 'utc')::date), 'it stores 3');
update bestie.google_usage set calls = 898 where kind = 'photo';
select pg_temp.check(not bestie.reserve_google_calls('photo', 3, 900), 'from 898, 3 more is refused');
select pg_temp.check((select calls = 898 from bestie.google_usage where kind = 'photo'), 'the count stays 898');
update bestie.google_usage set calls = 897 where kind = 'photo';
select pg_temp.check(bestie.reserve_google_calls('photo', 3, 900), 'from 897, 3 more fits');
select pg_temp.check((select calls = 900 from bestie.google_usage where kind = 'photo'), 'it stores 900');
delete from bestie.google_usage where kind = 'photo';
select pg_temp.check(bestie.reserve_google_calls('details', 2, 10) and bestie.reserve_google_calls('details', 2, 10), 'two reservations in a row both succeed');
select pg_temp.check((select calls = 4 from bestie.google_usage where kind = 'details'), 'and both count');
select pg_temp.check(not bestie.reserve_google_calls('map', 11, 10), 'a first reservation over the cap is refused');
select pg_temp.check(not exists (select 1 from bestie.google_usage where kind = 'map'), 'and stores nothing');
select bestie.reserve_google_calls('photo', 1, 900) \gset
select pg_temp.check(not bestie.reserve_google_calls('photo', -1, 900), 'a negative reservation is refused');
select pg_temp.check((select calls = 1 from bestie.google_usage where kind = 'photo'), 'and changes nothing');
select pg_temp.raises($q$select bestie.reserve_google_calls('street', 1, 10)$q$, '23514', 'an unknown kind is refused');

-- ===== Who can call: service_role only =====
reset role;
set role anon;
select pg_temp.raises($q$select bestie.undo_catalogue_decision(null, 'place', null, null, null)$q$, '42501', 'anon cannot call undo_catalogue_decision');
select pg_temp.raises($q$select bestie.reserve_google_calls('photo', 1, 10)$q$, '42501', 'anon cannot call reserve_google_calls');
reset role;
set role authenticated;
select pg_temp.raises($q$select bestie.undo_catalogue_decision(null, 'place', null, null, null)$q$, '42501', 'authenticated cannot call undo_catalogue_decision');
select pg_temp.raises($q$select bestie.reserve_google_calls('photo', 1, 10)$q$, '42501', 'authenticated cannot call reserve_google_calls');
select pg_temp.raises($q$select * from bestie.google_usage$q$, '42501', 'authenticated cannot read google_usage');
reset role;

do $$ begin raise notice 'CATALOGUE UNDO TESTS PASSED'; end $$;
