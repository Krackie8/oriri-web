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
