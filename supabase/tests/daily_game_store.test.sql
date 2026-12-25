-- Bestie game, step 1: the daily game's tables, and the exact statements the edge function's Postgres store
-- (supabase/functions/server/index.tsx, postgresBestieStore) runs for them, run as it runs them.
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'not ok - %', label; end if;
  raise notice 'ok - %', label;
end $$;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000009a1', 'g1@example.test'), ('00000000-0000-0000-0000-0000000009a2', 'g2@example.test');
insert into bestie.members (id, home_area, adult_confirmed_at) values
  ('00000000-0000-0000-0000-0000000009a1', 'Dubai Marina', now()), ('00000000-0000-0000-0000-0000000009a2', 'Deira', now());

-- Setup: one active plan for her (walk 20 min, fridge 10 min, firstbreath 1 min) and one for the other Member.
insert into bestie.check_ins (id, member_id, energy, time_min, budget_aed, city, area, created_at) values
  ('00000000-0000-0000-0000-00000009c101', '00000000-0000-0000-0000-0000000009a1', 'steady', 120, 100, 'dubai', 'Dubai Marina', '2026-12-20T05:00:00Z'),
  ('00000000-0000-0000-0000-00000009c102', '00000000-0000-0000-0000-0000000009a1', 'steady', 120, 100, 'dubai', 'Dubai Marina', '2026-12-20T05:30:00Z'),
  ('00000000-0000-0000-0000-00000009c201', '00000000-0000-0000-0000-0000000009a2', 'steady', 120, 100, 'dubai', 'Deira', '2026-12-20T05:00:00Z');
insert into bestie.day_plans (id, member_id, check_in_id, plan_date, status, created_at) values
  ('00000000-0000-0000-0000-00000009d101', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009c101', '2026-12-20', 'replaced', '2026-12-20T05:00:00Z'),
  ('00000000-0000-0000-0000-00000009d102', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009c102', '2026-12-20', 'active', '2026-12-20T05:30:00Z'),
  ('00000000-0000-0000-0000-00000009d201', '00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009c201', '2026-12-20', 'active', '2026-12-20T05:00:00Z');
insert into bestie.suggestions (id, member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, outcome, engine_version, created_at)
select v.id::uuid, v.member::uuid, v.plan::uuid, v.ci::uuid, c.id, c.pillars[1], 'completed', 'bestie-7', '2026-12-20T05:30:00Z'
from (values
  ('00000000-0000-0000-0000-00000009e101', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009d102', '00000000-0000-0000-0000-00000009c102', 'walk'),
  ('00000000-0000-0000-0000-00000009e102', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009d102', '00000000-0000-0000-0000-00000009c102', 'fridge'),
  ('00000000-0000-0000-0000-00000009e103', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009d102', '00000000-0000-0000-0000-00000009c102', 'firstbreath'),
  ('00000000-0000-0000-0000-00000009e201', '00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009d201', '00000000-0000-0000-0000-00000009c201', 'walk')
) as v(id, member, plan, ci, slug) join bestie.catalogue_items c on c.slug = v.slug;
insert into bestie.completions (id, member_id, suggestion_id, proof_kind, completed_at) values
  ('00000000-0000-0000-0000-00000009f101', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009e101', 'tick', '2026-12-20T06:00:00Z'),
  ('00000000-0000-0000-0000-00000009f102', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009e102', 'tick', '2026-12-20T09:00:00Z'),
  ('00000000-0000-0000-0000-00000009f103', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009e103', 'tick', '2026-12-20T09:30:00Z'),
  ('00000000-0000-0000-0000-00000009f201', '00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009e201', 'tick', '2026-12-20T06:00:00Z');

-- 0. The migration: the first-breath item, the new member columns, and who can reach the new tables.
select pg_temp.check((select pillars = '{mindset}' and duration_min = 1 and cost_aed = 0 and is_light and not is_fallback and status = 'approved'
  and retired_at is null and energy_fit = '{low,steady,high}' and goals = '{recharge,unwind,focus}'
  from bestie.catalogue_items where slug = 'firstbreath'), 'the firstbreath item is a free one-minute light Mindset item');
select pg_temp.check((select count(*) from bestie.catalogue_items where slug = 'firstbreath') = 1, 'and there is one of it');
select pg_temp.check((select first_breath_offered_at is null and photo_path is null from bestie.members where id = '00000000-0000-0000-0000-0000000009a1'),
  'a Member starts with no first-breath offer and no photo');
select pg_temp.check(not has_table_privilege('authenticated', 'bestie.closed_days', 'select')
  and not has_table_privilege('authenticated', 'bestie.member_badges', 'select')
  and not has_table_privilege('authenticated', 'bestie.drop_rolls', 'select'), 'a signed-in Member cannot read the game tables directly');
select pg_temp.check(has_table_privilege('service_role', 'bestie.closed_days', 'insert, update')
  and has_table_privilege('service_role', 'bestie.member_badges', 'insert, update')
  and has_table_privilege('service_role', 'bestie.drop_rolls', 'insert'), 'service_role can write them');
select pg_temp.check((select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'bestie' and c.relname in ('closed_days', 'member_badges', 'drop_rolls')), 'row level security is on');

-- 1. upsertClosedDay: insert, or keep the higher grade; returns the stored grade.
create or replace function pg_temp.upsert_day(member uuid, d text, g text, at timestamptz) returns text language plpgsql as $$
declare stored text;
begin
  perform 1 from bestie.members where id = member for update;
  insert into bestie.closed_days (member_id, day, grade, closed_at)
  values (member, d::date, g::bestie.day_grade, at)
  on conflict (member_id, day) do update set grade = greatest(bestie.closed_days.grade, excluded.grade)
  returning grade::text into stored;
  return stored;
end $$;
begin;
set local role service_role;
select pg_temp.check(pg_temp.upsert_day('00000000-0000-0000-0000-0000000009a1', '2026-12-20', 'full', '2026-12-20T09:00:00Z') = 'full', 'a new day stores its grade');
select pg_temp.check(pg_temp.upsert_day('00000000-0000-0000-0000-0000000009a1', '2026-12-20', 'light', '2026-12-20T10:00:00Z') = 'full', 'a lower grade leaves full');
select pg_temp.check(pg_temp.upsert_day('00000000-0000-0000-0000-0000000009a1', '2026-12-20', 'big', '2026-12-20T11:00:00Z') = 'big', 'a higher grade raises it to big');
select pg_temp.check(pg_temp.upsert_day('00000000-0000-0000-0000-0000000009a1', '2026-12-20', 'full', '2026-12-20T12:00:00Z') = 'big', 'and big stays');
select pg_temp.check((select count(*) from bestie.closed_days where member_id = '00000000-0000-0000-0000-0000000009a1') = 1, 'one row per Member per day');
select pg_temp.check((select closed_at = '2026-12-20T09:00:00Z' from bestie.closed_days where member_id = '00000000-0000-0000-0000-0000000009a1'), 'closed_at keeps the first close');
select pg_temp.check(pg_temp.upsert_day('00000000-0000-0000-0000-0000000009a2', '2026-12-20', 'light', '2026-12-20T09:00:00Z') = 'light', 'another Member has her own day');
select pg_temp.check(pg_temp.upsert_day('00000000-0000-0000-0000-0000000009a1', '2026-12-21', 'light', '2026-12-21T09:00:00Z') = 'light', 'and a later day is a new row');
-- closedDays reads the day as text, not a Date.
create temp table closed_read on commit drop as
  select to_char(day, 'YYYY-MM-DD') as day, grade::text as grade from bestie.closed_days
  where member_id = '00000000-0000-0000-0000-0000000009a1' order by day;
select pg_temp.check((select string_agg(day || ':' || grade, ',' order by day) from closed_read) = '2026-12-20:big,2026-12-21:light', 'closedDays reads day as YYYY-MM-DD with its grade');
commit;

-- 2. awardBadges: one live badge per Member and key; a drop needs a live Completion.
create or replace function pg_temp.award(member uuid, awards jsonb, at timestamptz) returns text[] language plpgsql as $$
declare keys text[];
begin
  perform 1 from bestie.members where id = member for update;
  with ins as (
    insert into bestie.member_badges (member_id, badge_key, completion_id, earned_at)
    select member, a.key, a."completionId", at
    from jsonb_to_recordset(awards::jsonb) as a(key text, "completionId" uuid)
    where a."completionId" is null
       or exists (select 1 from bestie.completions c where c.id = a."completionId" and c.member_id = member and c.undone_at is null)
    on conflict (member_id, badge_key) where undone_at is null do nothing
    returning badge_key)
  select coalesce(array_agg(badge_key), '{}') into keys from ins;
  return keys;
end $$;
begin;
set local role service_role;
select pg_temp.check(pg_temp.award('00000000-0000-0000-0000-0000000009a1', '[{"key":"full1","completionId":null}]', '2026-12-20T09:00:00Z') = array['full1'], 'a first award returns its key');
select pg_temp.check(pg_temp.award('00000000-0000-0000-0000-0000000009a1', '[{"key":"full1","completionId":null},{"key":"full7","completionId":null}]', '2026-12-20T09:00:00Z') = array['full7'],
  'member_badges_one_live: a second award of a live key returns no row');
select pg_temp.check(pg_temp.award('00000000-0000-0000-0000-0000000009a1', '[{"key":"big1","completionId":null},{"key":"big1","completionId":null}]', '2026-12-20T09:00:00Z') = array['big1'],
  'the same key twice in one call is awarded once');
select pg_temp.check((select count(*) from bestie.member_badges where member_id = '00000000-0000-0000-0000-0000000009a1' and undone_at is null) = 3, 'three live badges');
select pg_temp.check(pg_temp.award('00000000-0000-0000-0000-0000000009a2', '[{"key":"full1","completionId":null}]', '2026-12-20T09:00:00Z') = array['full1'], 'another Member can hold the same key');
select pg_temp.check(pg_temp.award('00000000-0000-0000-0000-0000000009a1', '[{"key":"drop1","completionId":"00000000-0000-0000-0000-00000009f201"}]', '2026-12-20T09:00:00Z') = '{}',
  'a drop cannot point at another Member''s Completion');
-- badges reads live rows only.
create temp table badges_read on commit drop as
  select badge_key, to_char(earned_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as earned_at, completion_id from bestie.member_badges
  where member_id = '00000000-0000-0000-0000-0000000009a1' and undone_at is null order by member_badges.earned_at, badge_key;
select pg_temp.check((select count(*) from badges_read) = 3 and (select bool_and(earned_at = '2026-12-20T09:00:00.000Z') from badges_read), 'badges reads her live rows with the same ISO string toISOString() gives');
commit;
do $$ begin
  insert into bestie.member_badges (member_id, badge_key, earned_at) values ('00000000-0000-0000-0000-0000000009a1', 'full1', now());
  raise exception 'a second live badge was accepted';
exception when unique_violation then raise notice 'ok - member_badges_one_live refuses a second live row directly';
end $$;

-- 3. undoCompletion takes back the drop that Completion made, in the same transaction.
create or replace function pg_temp.undo(cid uuid, member uuid, at timestamptz) returns boolean language plpgsql as $$
declare sid uuid;
begin
  perform 1 from bestie.members where id = member for update;
  update bestie.completions set undone_at = at
  where id = cid and member_id = member and undone_at is null
  returning suggestion_id into sid;
  if sid is null then return false; end if;
  update bestie.suggestions s
  set outcome = case when d.status <> 'active' then 'replaced' when s.choice_rank > 1 then 'not_picked' else 'shown' end::bestie.suggestion_outcome,
      outcome_at = at
  from bestie.day_plans d
  where s.id = sid and d.id = s.day_plan_id and s.outcome = 'completed';
  update bestie.member_badges set undone_at = at
  where completion_id = cid and member_id = member and undone_at is null;
  return true;
end $$;
begin;
set local role service_role;
select pg_temp.check(pg_temp.award('00000000-0000-0000-0000-0000000009a1', '[{"key":"drop1","completionId":"00000000-0000-0000-0000-00000009f101"}]', '2026-12-20T06:00:00Z') = array['drop1'],
  'a drop is awarded for a live Completion');
select pg_temp.check(pg_temp.undo('00000000-0000-0000-0000-00000009f101', '00000000-0000-0000-0000-0000000009a1', '2026-12-20T07:00:00Z'), 'the undo succeeds');
select pg_temp.check((select undone_at is not null from bestie.member_badges where badge_key = 'drop1' and member_id = '00000000-0000-0000-0000-0000000009a1'),
  'undo frees the drop: its row is marked undone');
select pg_temp.check((select count(*) from bestie.member_badges where member_id = '00000000-0000-0000-0000-0000000009a1' and undone_at is null) = 3,
  'the ladder badges are untouched');
select pg_temp.check(pg_temp.award('00000000-0000-0000-0000-0000000009a1', '[{"key":"drop1","completionId":"00000000-0000-0000-0000-00000009f102"}]', '2026-12-20T09:05:00Z') = array['drop1'],
  'and the key can drop again on a later Completion');
select pg_temp.check((select count(*) from bestie.member_badges where badge_key = 'drop1' and member_id = '00000000-0000-0000-0000-0000000009a1') = 2, 'the undone row stays as history');
select pg_temp.check(pg_temp.award('00000000-0000-0000-0000-0000000009a1', '[{"key":"drop2","completionId":"00000000-0000-0000-0000-00000009f101"}]', '2026-12-20T09:06:00Z') = '{}',
  'no live drop on an undone Completion');
commit;

-- 4. recordRoll: the first roll of a Suggestion counts, the second does not.
create or replace function pg_temp.roll(sid uuid, key text, at timestamptz) returns boolean language plpgsql as $$
declare got uuid;
begin
  insert into bestie.drop_rolls (suggestion_id, badge_key, rolled_at) values (sid, key, at)
  on conflict (suggestion_id) do nothing
  returning suggestion_id into got;
  return got is not null;
end $$;
begin;
set local role service_role;
select pg_temp.check(pg_temp.roll('00000000-0000-0000-0000-00000009e102', 'drop1', '2026-12-20T09:00:00Z'), 'the first roll is recorded');
select pg_temp.check(not pg_temp.roll('00000000-0000-0000-0000-00000009e102', null, '2026-12-20T09:01:00Z'), 'roll once: a second roll returns no row');
select pg_temp.check((select badge_key from bestie.drop_rolls where suggestion_id = '00000000-0000-0000-0000-00000009e102') = 'drop1', 'and the first result stands');
select pg_temp.check(pg_temp.roll('00000000-0000-0000-0000-00000009e101', null, '2026-12-20T09:00:00Z'), 'a roll with no drop is recorded too');
select pg_temp.check(not pg_temp.roll('00000000-0000-0000-0000-00000009e101', 'drop2', '2026-12-20T09:01:00Z'), 'and cannot be re-rolled into a drop');
commit;

-- 5. todayMinutes and minutesSince: live Completions only, the first breath left out. (f101 is undone by section 3.)
begin;
set local role service_role;
select pg_temp.check((select coalesce(sum(coalesce(s.activity_min, i.duration_min)), 0)::int
  from bestie.completions c join bestie.suggestions s on s.id = c.suggestion_id join bestie.catalogue_items i on i.id = s.catalogue_item_id
  where c.member_id = '00000000-0000-0000-0000-0000000009a1' and c.undone_at is null and i.slug is distinct from 'firstbreath'
    and c.completed_at >= '2026-12-19T20:00:00.000Z'::timestamptz and c.completed_at < '2026-12-20T20:00:00.000Z'::timestamptz) = 10,
  'todayMinutes: the undone walk and the first breath are left out, leaving the 10-minute fridge');
select pg_temp.check((select coalesce(sum(coalesce(s.activity_min, i.duration_min)), 0)::int
  from bestie.completions c join bestie.suggestions s on s.id = c.suggestion_id join bestie.catalogue_items i on i.id = s.catalogue_item_id
  where c.member_id = '00000000-0000-0000-0000-0000000009a1' and c.undone_at is null and i.slug is distinct from 'firstbreath'
    and c.completed_at >= '2026-12-19T20:00:00.000Z'::timestamptz) = 10, 'minutesSince: the same, with no end');
select pg_temp.check((select coalesce(sum(coalesce(s.activity_min, i.duration_min)), 0)::int
  from bestie.completions c join bestie.suggestions s on s.id = c.suggestion_id join bestie.catalogue_items i on i.id = s.catalogue_item_id
  where c.member_id = '00000000-0000-0000-0000-0000000009a1' and c.undone_at is null and i.slug is distinct from 'firstbreath'
    and c.completed_at >= '2026-12-20T09:00:00.000Z'::timestamptz and c.completed_at < '2026-12-20T09:00:00.000Z'::timestamptz) = 0,
  'an empty window sums to 0, not null');
select pg_temp.check((select coalesce(sum(coalesce(s.activity_min, i.duration_min)), 0)::int
  from bestie.completions c join bestie.suggestions s on s.id = c.suggestion_id join bestie.catalogue_items i on i.id = s.catalogue_item_id
  where c.member_id = '00000000-0000-0000-0000-0000000009a2' and c.undone_at is null and i.slug is distinct from 'firstbreath'
    and c.completed_at >= '2026-12-19T20:00:00.000Z'::timestamptz) = 20, 'another Member''s minutes are her own');
commit;

-- 5b. A Suggestion with its venue's own minutes (bestie-10) counts those, never the catalogue's or travel.
begin;
set local role service_role;
update bestie.suggestions set activity_min = 7, travel_min = 20 where id = '00000000-0000-0000-0000-00000009e102';
select pg_temp.check((select coalesce(sum(coalesce(s.activity_min, i.duration_min)), 0)::int
  from bestie.completions c join bestie.suggestions s on s.id = c.suggestion_id join bestie.catalogue_items i on i.id = s.catalogue_item_id
  where c.member_id = '00000000-0000-0000-0000-0000000009a1' and c.undone_at is null and i.slug is distinct from 'firstbreath'
    and c.completed_at >= '2026-12-19T20:00:00.000Z'::timestamptz and c.completed_at < '2026-12-20T20:00:00.000Z'::timestamptz) = 7,
  'todayMinutes: a snapshot activity_min replaces the catalogue minutes, and travel is not counted');
rollback;

-- 6. First-breath offer and profile photo.
begin;
set local role service_role;
update bestie.members set first_breath_offered_at = '2026-12-20T06:00:00Z'::timestamptz
  where id = '00000000-0000-0000-0000-0000000009a1' and first_breath_offered_at is null;
update bestie.members set first_breath_offered_at = '2026-12-25T06:00:00Z'::timestamptz
  where id = '00000000-0000-0000-0000-0000000009a1' and first_breath_offered_at is null;
select pg_temp.check((select to_char(first_breath_offered_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') = '2026-12-20T06:00:00.000Z'
  from bestie.members where id = '00000000-0000-0000-0000-0000000009a1'), 'markFirstBreathOffered keeps the first mark');
select pg_temp.check((select first_breath_offered_at is null from bestie.members where id = '00000000-0000-0000-0000-0000000009a2'), 'and touches no one else');
update bestie.members set photo_path = '00000000-0000-0000-0000-0000000009a1/profile.jpg' where id = '00000000-0000-0000-0000-0000000009a1';
select pg_temp.check((select photo_path from bestie.members where id = '00000000-0000-0000-0000-0000000009a1') = '00000000-0000-0000-0000-0000000009a1/profile.jpg', 'sets the profile photo path');
update bestie.members set photo_path = null where id = '00000000-0000-0000-0000-0000000009a1';
select pg_temp.check((select photo_path is null from bestie.members where id = '00000000-0000-0000-0000-0000000009a1'), 'and clears it');
commit;

-- 7. appendSuggestion: onto her active plan only, and the first breath once ever, under her lock.
-- She (9a1) already has a first breath (e103). The other Member (9a2) has none yet: give her a replaced plan
-- and a later day's active plan to try it on.
insert into bestie.check_ins (id, member_id, energy, time_min, budget_aed, city, area, created_at) values
  ('00000000-0000-0000-0000-00000009c202', '00000000-0000-0000-0000-0000000009a2', 'steady', 120, 100, 'dubai', 'Deira', '2026-12-20T04:00:00Z'),
  ('00000000-0000-0000-0000-00000009c203', '00000000-0000-0000-0000-0000000009a2', 'steady', 120, 100, 'dubai', 'Deira', '2026-12-21T05:00:00Z');
insert into bestie.day_plans (id, member_id, check_in_id, plan_date, status, created_at) values
  ('00000000-0000-0000-0000-00000009d202', '00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009c202', '2026-12-20', 'replaced', '2026-12-20T04:00:00Z'),
  ('00000000-0000-0000-0000-00000009d203', '00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009c203', '2026-12-21', 'active', '2026-12-21T05:00:00Z');
create or replace function pg_temp.append(member uuid, plan uuid) returns uuid language plpgsql as $$
declare got uuid;
declare item uuid := (select id from bestie.catalogue_items where slug = 'firstbreath');
begin
  perform 1 from bestie.members where id = member for update;
  insert into bestie.suggestions (member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, is_light, is_new_for_you, reason,
                                  outcome, engine_version)
  select p.member_id, p.id, p.check_in_id, item, 'mindset'::bestie.pillar, false, false,
         'r', 'shown', 'bestie-7'
  from bestie.day_plans p
  where p.id = plan and p.member_id = member and p.status = 'active'
    and not exists (
      select 1 from bestie.suggestions x
      join bestie.catalogue_items i on i.id = x.catalogue_item_id
      where x.member_id = p.member_id and i.slug = 'firstbreath' and i.id = item)
  returning id into got;
  return got;
end $$;
begin;
set local role service_role;
select pg_temp.check(pg_temp.append('00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009d202') is null, 'on a replaced plan it inserts nothing');
select pg_temp.check(pg_temp.append('00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009d102') is null, 'nor onto another Member''s plan');
create temp table appended on commit drop as select pg_temp.append('00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009d201') as id;
select pg_temp.check((select id from appended) is not null, 'appendSuggestion adds to her active plan');
select pg_temp.check((select member_id = '00000000-0000-0000-0000-0000000009a2' and day_plan_id = '00000000-0000-0000-0000-00000009d201'
  and check_in_id = '00000000-0000-0000-0000-00000009c201' and outcome = 'shown' from bestie.suggestions where id = (select id from appended)),
  'with the plan''s member and Check-in, shown');
select pg_temp.check(pg_temp.append('00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009d201') is null,
  'a second first breath on the same plan is refused');
select pg_temp.check(pg_temp.append('00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-00000009d203') is null,
  'and on a later day too: once ever');
select pg_temp.check(pg_temp.append('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000009d102') is null,
  'she, who had one already (done, on any plan), gets no second');
select pg_temp.check((select count(*) from bestie.suggestions where day_plan_id in ('00000000-0000-0000-0000-00000009d101', '00000000-0000-0000-0000-00000009d202', '00000000-0000-0000-0000-00000009d203')) = 0
  and (select count(*) from bestie.suggestions where day_plan_id = '00000000-0000-0000-0000-00000009d201') = 2,
  'those plans hold only what they had, plus the one first breath');
select pg_temp.check((select count(*) from bestie.suggestions s join bestie.catalogue_items i on i.id = s.catalogue_item_id
  where s.member_id = '00000000-0000-0000-0000-0000000009a1' and i.slug = 'firstbreath') = 1, 'she still has her one');
commit;

-- 8. Deleting the account takes her game rows with it.
select pg_temp.check((select count(*) from bestie.closed_days where member_id = '00000000-0000-0000-0000-0000000009a1') > 0
  and (select count(*) from bestie.member_badges where member_id = '00000000-0000-0000-0000-0000000009a1') > 0, 'she has game rows before');
delete from auth.users where id = '00000000-0000-0000-0000-0000000009a1';
select pg_temp.check((select count(*) from bestie.closed_days where member_id = '00000000-0000-0000-0000-0000000009a1') = 0, 'deleting the auth user removes her closed days');
select pg_temp.check((select count(*) from bestie.member_badges where member_id = '00000000-0000-0000-0000-0000000009a1') = 0, 'and her badges');
select pg_temp.check((select count(*) from bestie.closed_days where member_id = '00000000-0000-0000-0000-0000000009a2') = 1, 'and no one else''s');

\echo 'DAILY GAME STORE TESTS PASSED'
