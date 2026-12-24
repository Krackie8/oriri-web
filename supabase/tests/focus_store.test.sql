-- Focus and Status: the Check-in's focus, a choice's rank, and the Catalogue that goes with them.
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

-- 1. The new columns, written as the edge function's service_role. Rolled back.
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000fa1', 'f@example.test');
insert into bestie.members (id, home_area, adult_confirmed_at) values ('00000000-0000-0000-0000-000000000fa1', 'Jumeirah', now());
set local role service_role;
create or replace function pg_temp.check_in(focus text) returns text language sql as $$
  select format($q$insert into bestie.check_ins (member_id, energy, time_min, budget_aed, area, focus)
    values ('00000000-0000-0000-0000-000000000fa1', 'steady', 60, 0, 'Jumeirah', %L)$q$, focus)
$$;
select pg_temp.raises(pg_temp.check_in('{}'), '23514', 'an empty focus is refused');
select pg_temp.raises(pg_temp.check_in('{move,move}'), '23514', 'a repeated Pillar is refused');
select pg_temp.raises(pg_temp.check_in('{move,NULL}'), '23514', 'a missing Pillar is refused');
insert into bestie.check_ins (id, member_id, energy, time_min, budget_aed, area, focus)
  values ('00000000-0000-0000-0000-000000000fc1', '00000000-0000-0000-0000-000000000fa1', 'steady', 60, 0, 'Jumeirah', '{meal,move}');
select pg_temp.check((select focus::text[] = array['meal','move'] from bestie.check_ins where id = '00000000-0000-0000-0000-000000000fc1'),
  'focus keeps her picks in the order she tapped them');
insert into bestie.check_ins (member_id, energy, time_min, budget_aed, area, focus)
  values ('00000000-0000-0000-0000-000000000fa1', 'steady', 60, 0, 'Jumeirah', '{move,meal,mindset,meet_up}'),
         ('00000000-0000-0000-0000-000000000fa1', 'steady', 60, 0, 'Jumeirah', null);
select pg_temp.check(true, 'all four Pillars, and no focus (the old app), are accepted');

insert into bestie.day_plans (id, member_id, check_in_id, plan_date)
  values ('00000000-0000-0000-0000-000000000fd1', '00000000-0000-0000-0000-000000000fa1', '00000000-0000-0000-0000-000000000fc1', '2026-12-24');
create or replace function pg_temp.suggest(choice int) returns text language sql as $$
  select format($q$insert into bestie.suggestions (member_id, day_plan_id, check_in_id, pillar, engine_version, choice_rank)
    values ('00000000-0000-0000-0000-000000000fa1', '00000000-0000-0000-0000-000000000fd1', '00000000-0000-0000-0000-000000000fc1', 'meal', 'bestie-11', %L)$q$, choice)
$$;
select pg_temp.raises(pg_temp.suggest(0), '23514', 'a choice rank of 0 is refused');
select pg_temp.raises(pg_temp.suggest(4), '23514', 'a choice rank of 4 is refused');
do $$ begin
  execute pg_temp.suggest(1); execute pg_temp.suggest(3); execute pg_temp.suggest(null);
end $$;
select pg_temp.check((select count(*) from bestie.suggestions where day_plan_id = '00000000-0000-0000-0000-000000000fd1') = 3,
  'ranks 1 to 3, and none, are accepted');
rollback;

-- 1b. The store's statements for a Check-in with focus, as index.tsx runs them. Rolled back.
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000fa2', 'g@example.test');
insert into bestie.members (id, home_area, adult_confirmed_at) values ('00000000-0000-0000-0000-000000000fa2', 'Jumeirah', now());
set local role service_role;
-- recordPlan: `picks` are slug, Pillar, outcome and rank.
create or replace function pg_temp.record_focus(focus text, day date, at timestamptz, picks jsonb) returns uuid language plpgsql as $$
declare m constant uuid := '00000000-0000-0000-0000-000000000fa2'; ci uuid; dp uuid;
begin
  perform 1 from bestie.members where id = m for update;
  with old as (
    update bestie.day_plans set status = 'replaced', replaced_at = at
    where member_id = m and plan_date = day and status = 'active'
    returning id)
  update bestie.suggestions set outcome = 'replaced', outcome_at = at
  where day_plan_id in (select id from old) and outcome in ('shown', 'accepted');
  insert into bestie.check_ins (member_id, energy, time_min, budget_aed, goal, focus, city, area, created_at)
  values (m, 'steady', 60, 200, null::text::bestie.goal, focus::text::bestie.pillar[], 'dubai', 'Jumeirah', at) returning id into ci;
  insert into bestie.day_plans (member_id, check_in_id, plan_date, created_at) values (m, ci, day, at) returning id into dp;
  insert into bestie.suggestions (member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, is_light, is_new_for_you, reason,
                                  outcome, engine_version, replaces_id, created_at,
                                  cost_aed, activity_min, travel_min, place_scope, places_shown, choice_rank)
  select member_id, day_plan_id, check_in_id, catalogue_item_id, pillar::bestie.pillar, is_light, is_new_for_you, reason,
         outcome::bestie.suggestion_outcome, engine_version, replaces_id, created_at,
         cost_aed, activity_min, travel_min, place_scope, coalesce(places_shown, '{}'), choice_rank
  from jsonb_to_recordset(coalesce((
    select jsonb_agg(jsonb_build_object('member_id', m, 'day_plan_id', dp, 'check_in_id', ci, 'catalogue_item_id', c.id, 'pillar', x.pillar,
      'is_light', c.is_light, 'is_new_for_you', false, 'reason', 'because', 'outcome', x.outcome, 'engine_version', 'bestie-11',
      'replaces_id', null, 'created_at', at, 'choice_rank', x.rank))
    from jsonb_to_recordset(picks) as x(slug text, pillar text, outcome text, rank int) join bestie.catalogue_items c on c.slug = x.slug), '[]'::jsonb))
    as s(member_id uuid, day_plan_id uuid, check_in_id uuid, catalogue_item_id uuid, pillar text, is_light boolean, is_new_for_you boolean,
         reason text, outcome text, engine_version text, replaces_id uuid, created_at timestamptz,
         cost_aed numeric, activity_min integer, travel_min integer, place_scope text, places_shown uuid[], choice_rank smallint);
  return dp;
end $$;
-- loadStoredPlan's Suggestions.
create or replace function pg_temp.load(plan uuid) returns table (n bigint, pillar text, outcome text, choice_rank smallint, item_slug text, item_pillars text[]) language sql as $$
  select row_number() over (), q.pillar, q.outcome, q.choice_rank, q.item_slug, q.item_pillars from (
    select s.id, s.catalogue_item_id, s.pillar::text, s.is_light, s.is_new_for_you, s.reason, s.outcome::text, s.engine_version, s.replaces_id, s.feel,
           to_json(s.created_at) #>> '{}' as created_at,
           s.cost_aed::float8 as cost_aed, s.activity_min, s.travel_min, s.place_scope, s.places_shown, s.choice_rank,
           i.slug as item_slug, i.pillars::text[] as item_pillars
    from bestie.suggestions s left join bestie.catalogue_items i on i.id = s.catalogue_item_id
    where s.day_plan_id = plan order by s.pillar, s.created_at, s.id) q
$$;
create temp table fp on commit drop as select pg_temp.record_focus('{meal}', '2026-12-20', '2026-12-20T05:00:00Z', '[
  {"slug":"bowl","pillar":"meal","outcome":"shown","rank":1},
  {"slug":"oats","pillar":"meal","outcome":"not_picked","rank":2},
  {"slug":"mezze","pillar":"meal","outcome":"not_picked","rank":3}]') as id;
select pg_temp.check((select array_agg(l.choice_rank || ':' || l.outcome || ':' || l.item_slug order by l.choice_rank) from fp, pg_temp.load(fp.id) l)
  = array['1:shown:bowl','2:not_picked:oats','3:not_picked:mezze'], 'a plan for one Pillar keeps its pick and its choices, with their ranks');
select pg_temp.check((select count(distinct s.created_at) = 1 from bestie.suggestions s, fp where s.day_plan_id = fp.id), 'all three count from the Check-in');
select pg_temp.check((select array_agg(s.choice_rank order by s.choice_rank) from bestie.suggestions s join bestie.day_plans d on d.id = s.day_plan_id
  where s.member_id = '00000000-0000-0000-0000-000000000fa2' and d.plan_date >= '2026-12-01' and s.catalogue_item_id is not null) = array[1,2,3]::smallint[],
  'history gives each rank');
create or replace function pg_temp.ever() returns text[] language sql as $$
  select array_agg(c.slug order by c.slug) from (
    select distinct catalogue_item_id from bestie.suggestions
    where member_id = '00000000-0000-0000-0000-000000000fa2' and catalogue_item_id is not null and not (outcome = 'not_picked' and choice_rank is not null)) e
  join bestie.catalogue_items c on c.id = e.catalogue_item_id
$$;
select pg_temp.check(pg_temp.ever() = array['bowl'], 'everShown leaves out the choices she did not pick');
create temp table fp2 on commit drop as select pg_temp.record_focus('{meet_up,mindset,meal}', '2026-12-20', '2026-12-20T06:00:00Z', '[
  {"slug":"colleaguelunch","pillar":"meal","outcome":"shown"},
  {"slug":"friendwalk","pillar":"meet_up","outcome":"shown"},
  {"slug":"journal","pillar":"mindset","outcome":"shown"},
  {"slug":"stretch","pillar":"move","outcome":"not_picked"}]') as id;
select pg_temp.check((select array_agg(s.outcome::text order by s.choice_rank) from bestie.suggestions s, fp where s.day_plan_id = fp.id) = array['replaced','not_picked','not_picked'],
  'checking in again replaces the pick; the old choices stay not picked, on the old plan');
select pg_temp.check((select array_agg(l.pillar order by l.n) from fp2, pg_temp.load(fp2.id) l) = array['move','meal','mindset','meet_up'], 'a plan is read in Pillar order');
select pg_temp.check((select focus::text[] from bestie.check_ins c join bestie.day_plans d on d.check_in_id = c.id join fp2 on fp2.id = d.id) = array['meet_up','mindset','meal'],
  'her focus is read back in the order she tapped it');
select pg_temp.check(pg_temp.ever() = array['bowl','colleaguelunch','friendwalk','journal','stretch'], 'a swap option she passed on (no rank) still counts as shown');
update bestie.catalogue_items set retired_at = now() where slug = 'colleaguelunch';
select pg_temp.check((select l.item_pillars from fp2, pg_temp.load(fp2.id) l where l.item_slug = 'colleaguelunch') = array['meal','meet_up'], 'a retired item still says which Pillars it covered');
select pg_temp.check((select count(*) from pg_temp.load(pg_temp.record_focus('{move}', '2026-12-21', '2026-12-21T05:00:00Z', '[]'))) = 0, 'a plan with nothing in it is stored');

-- choose: what it answers is 'chosen', 'already' (the plan as it is) or 'refused' (null in the store).
create or replace function pg_temp.choose(m uuid, plan uuid, pick uuid, at timestamptz) returns text language plpgsql as $$
declare was text; n int;
begin
  perform 1 from bestie.members where id = m for update;
  select s.outcome::text into was
  from bestie.suggestions s join bestie.day_plans d on d.id = s.day_plan_id
  where s.id = pick and d.id = plan and d.member_id = m and d.status = 'active'
    and s.choice_rank is not null and s.outcome in ('not_picked', 'shown', 'accepted')
    and not exists (select 1 from bestie.suggestions x
                    where x.day_plan_id = d.id and x.choice_rank is not null and x.outcome in ('completed', 'skipped', 'swapped'));
  if was is null then return 'refused'; end if;
  if was <> 'not_picked' then return 'already'; end if;
  update bestie.suggestions set outcome = 'not_picked', outcome_at = at
  where day_plan_id = plan and choice_rank is not null and outcome in ('shown', 'accepted');
  get diagnostics n = row_count;
  if n = 0 then return 'refused'; end if;
  if n > 1 then raise exception 'plan % had % shown choices', plan, n; end if;
  update bestie.suggestions set outcome = 'shown', outcome_at = at where id = pick;
  return 'chosen';
end $$;
-- setOutcome, as a skip uses it.
create or replace function pg_temp.skip(m uuid, pick uuid, at timestamptz) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform 1 from bestie.members where id = m for update;
  update bestie.suggestions set outcome = 'skipped'::bestie.suggestion_outcome, outcome_at = at
  where id = pick and member_id = m and outcome::text = any(array['shown', 'accepted']);
  get diagnostics n = row_count;
  return n;
end $$;
create temp table fp3 on commit drop as select pg_temp.record_focus('{meal}', '2026-12-22', '2026-12-22T05:00:00Z', '[
  {"slug":"bowl","pillar":"meal","outcome":"shown","rank":1},
  {"slug":"oats","pillar":"meal","outcome":"not_picked","rank":2},
  {"slug":"mezze","pillar":"meal","outcome":"not_picked","rank":3},
  {"slug":"toast","pillar":"meal","outcome":"not_picked"}]') as id;
create or replace function pg_temp.pick(want text) returns uuid language sql as $$
  select s.id from bestie.suggestions s join fp3 on fp3.id = s.day_plan_id join bestie.catalogue_items c on c.id = s.catalogue_item_id where c.slug = want
$$;
create or replace function pg_temp.choose3(want text, at timestamptz default '2026-12-22T05:10:00Z') returns text language sql as $$
  select pg_temp.choose('00000000-0000-0000-0000-000000000fa2', (select id from fp3), pg_temp.pick(want), at)
$$;
create or replace function pg_temp.outcomes() returns text[] language sql as $$
  select array_agg(s.outcome::text order by s.choice_rank) from bestie.suggestions s, fp3 where s.day_plan_id = fp3.id and s.choice_rank is not null
$$;
select pg_temp.check(pg_temp.choose3('oats') = 'chosen', 'she chooses the second');
select pg_temp.check(pg_temp.outcomes() = array['not_picked','shown','not_picked'], 'the first gives way to it');
select pg_temp.check(pg_temp.choose3('oats') = 'already', 'a second call in a row finds it shown');
select pg_temp.check(pg_temp.outcomes() = array['not_picked','shown','not_picked'], 'and changes nothing');
select pg_temp.check(pg_temp.choose3('mezze') = 'chosen' and pg_temp.choose3('bowl') = 'chosen', 'two different ones in a row are both taken');
select pg_temp.check(pg_temp.outcomes() = array['shown','not_picked','not_picked'], 'and only the last is shown');
select pg_temp.check((select count(distinct s.created_at) = 1 from bestie.suggestions s, fp3 where s.day_plan_id = fp3.id), 'all still count from the Check-in');
select pg_temp.check(pg_temp.choose3('toast') = 'refused', 'one with no rank is not a choice');
select pg_temp.check(pg_temp.choose('00000000-0000-0000-0000-000000000fa3', (select id from fp3), pg_temp.pick('oats'), now()) = 'refused', 'another Member cannot choose for her');
select pg_temp.check(pg_temp.choose('00000000-0000-0000-0000-000000000fa2', (select id from fp2), pg_temp.pick('oats'), now()) = 'refused', 'nor is it a choice of another plan');
select pg_temp.check(pg_temp.choose('00000000-0000-0000-0000-000000000fa2', fp.id, s.id, now()) = 'refused', 'a replaced plan cannot be chosen from')
  from fp join bestie.suggestions s on s.day_plan_id = fp.id where s.choice_rank = 2;
update bestie.catalogue_items set retired_at = now() where slug = 'bowl';
select pg_temp.check(pg_temp.choose3('oats') = 'chosen' and pg_temp.outcomes() = array['not_picked','shown','not_picked'], 'a retired one that was shown gives way like any other');
select pg_temp.check(pg_temp.skip('00000000-0000-0000-0000-000000000fa2', pg_temp.pick('bowl'), now()) = 0, 'a skip that arrives after a choose finds the old one no longer open');
savepoint open;
select pg_temp.check(pg_temp.skip('00000000-0000-0000-0000-000000000fa2', pg_temp.pick('oats'), now()) = 1 and pg_temp.choose3('mezze') = 'refused', 'after a skip there is nothing to choose');
rollback to open;
update bestie.suggestions set outcome = 'completed' where id = pg_temp.pick('oats');
select pg_temp.check(pg_temp.choose3('mezze') = 'refused', 'nor after a tick');
rollback to open;
update bestie.suggestions set outcome = 'swapped' where id = pg_temp.pick('oats');
select pg_temp.check(pg_temp.choose3('mezze') = 'refused', 'nor after a swap');
rollback to open;
update bestie.suggestions set outcome = 'not_picked' where id = pg_temp.pick('oats');
select pg_temp.check(pg_temp.choose3('mezze') = 'refused' and pg_temp.outcomes() = array['not_picked','not_picked','not_picked'], 'with none shown nothing is written');
rollback to open;
update bestie.suggestions set outcome = 'shown' where id = pg_temp.pick('bowl');
select pg_temp.raises($q$select pg_temp.choose3('mezze')$q$, 'P0001', 'with two shown it aborts');
select pg_temp.check(pg_temp.outcomes() = array['shown','shown','not_picked'], 'and takes its update back');
rollback to open;
-- suggestionToComplete's Suggestion.
select pg_temp.check((select s.choice_rank = 2 and s.outcome::text = 'shown' and d.plan_date::text = '2026-12-22' and d.status = 'active'
  from bestie.suggestions s join bestie.day_plans d on d.id = s.day_plan_id
  where s.id = pg_temp.pick('oats') and s.member_id = '00000000-0000-0000-0000-000000000fa2'), 'what she is about to complete carries its rank');
rollback;

-- 2. The Catalogue.
begin;
set local role service_role;
select pg_temp.check((select count(*) from bestie.places where source = 'manual' and source_id like 'osm:%' and status = 'approved') = 4,
  'four parks are approved');
select pg_temp.check((select count(*) from bestie.place_activities a join bestie.places p on p.id = a.place_id
  where p.source_id like 'osm:%' and a.status = 'approved' and a.price_min_aed = 0 and a.price_max_aed = 0
    and a.price_checked_at is not null and a.evidence_url like 'https://%') = 10, 'with 10 approved free activities, each checked and evidenced');
select pg_temp.check((select array_agg(c.slug order by c.slug) from bestie.place_activities a
  join bestie.places p on p.id = a.place_id join bestie.catalogue_items c on c.id = a.catalogue_item_id
  where p.source_id = 'osm:jlt-park') = array['outdoorgym','parkfriend','parkwalk'], 'JLT Park offers the walk, the walk with a friend and the gym');
select pg_temp.check((select count(*) from bestie.catalogue_items where slug in
  ('coffeefriend','colleaguelunch','lovedonesdinner','callfamily','parkfriend','parkwalk','outdoorgym')
  and retired_at is null and status = 'approved') = 7, 'the seven new activities are live');
select pg_temp.check((select intensity = 2 and needs_place and is_outdoor from bestie.catalogue_items where slug = 'outdoorgym'), 'the outdoor gym is a place activity of intensity 2');
select pg_temp.check((select pillars::text[] = array['mindset'] from bestie.catalogue_items where slug = 'massage'), 'massage is Me Time');
select pg_temp.check((select count(*) from bestie.catalogue_items where slug in ('massage','sauna','soundbath','spaday') and pillars::text[] = array['mindset']) = 4,
  'so are the sauna, the sound bath and the spa day');
select pg_temp.check((select pillars::text[] = array['meet_up'] from bestie.catalogue_items where slug = 'listentogether'), 'listening together is Meet');
select pg_temp.check(not exists (select 1 from bestie.daily_lines where goal is not null), 'no daily line is tagged with a goal');
select pg_temp.check(not exists (select 1 from bestie.daily_lines where is_active and body ilike '%stepsister%'), 'no active daily line mentions a Stepsister');
select pg_temp.check((select count(*) from bestie.daily_lines where is_active and body = $l$Connection counts. Message a friend, or join a Meet up. ✨$l$) = 1, 'the "join a Meet up" line stays on');
rollback;

-- 3. anon reads no Check-in.
begin;
set local role anon;
select pg_temp.raises($q$select count(*) from bestie.check_ins$q$, '42501', 'anon cannot read check_ins');
rollback;

\echo FOCUS STORE TESTS PASSED
