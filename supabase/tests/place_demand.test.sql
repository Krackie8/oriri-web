-- Admin place demand and stale prices: the DEMAND_SQL and STALE_SQL text from
-- supabase/functions/admin/placeDemand.ts, run verbatim ($1 = 4 weeks). Keep in step with that file.
\set ON_ERROR_STOP on
-- Runs in a transaction that is rolled back, so its fixtures never reach the other twin tests.
begin;
set client_min_messages = warning;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAIL: %', what; end if;
  raise notice 'ok - %', what;
end $$;
set client_min_messages = notice;

-- Fixtures: 5 Members with a Yoga Suggestion in Jumeirah (a full cell), 2 Members in Marina (under the floor).
insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-00000000b0' || lpad(g::text, 2, '0'))::uuid, 'pd' || g || '@example.test' from generate_series(1, 7) g;
insert into bestie.members (id, home_area, adult_confirmed_at)
  select ('00000000-0000-0000-0000-00000000b0' || lpad(g::text, 2, '0'))::uuid, 'Jumeirah', now() from generate_series(1, 7) g;
insert into bestie.check_ins (id, member_id, energy, time_min, budget_aed, goal, area)
  select ('00000000-0000-0000-0000-00000000c0' || lpad(g::text, 2, '0'))::uuid,
         ('00000000-0000-0000-0000-00000000b0' || lpad(g::text, 2, '0'))::uuid, 'steady', 120, 200, null,
         case when g <= 5 then 'Jumeirah' else 'Marina' end
  from generate_series(1, 7) g;
insert into bestie.day_plans (id, member_id, check_in_id, plan_date)
  select ('00000000-0000-0000-0000-00000000d0' || lpad(g::text, 2, '0'))::uuid,
         ('00000000-0000-0000-0000-00000000b0' || lpad(g::text, 2, '0'))::uuid,
         ('00000000-0000-0000-0000-00000000c0' || lpad(g::text, 2, '0'))::uuid, current_date
  from generate_series(1, 7) g;

set role service_role;
insert into bestie.catalogue_items (id, title, pillars, kind) values
  ('00000000-0000-0000-0000-00000000a001', 'Demand Yoga', '{mindset}', 'class'),
  ('00000000-0000-0000-0000-00000000a002', 'Demand Pottery', '{mindset}', 'class');
insert into bestie.suggestions (id, member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, outcome, engine_version, place_scope)
  select ('00000000-0000-0000-0000-00000000e0' || lpad(g::text, 2, '0'))::uuid,
         ('00000000-0000-0000-0000-00000000b0' || lpad(g::text, 2, '0'))::uuid,
         ('00000000-0000-0000-0000-00000000d0' || lpad(g::text, 2, '0'))::uuid,
         ('00000000-0000-0000-0000-00000000c0' || lpad(g::text, 2, '0'))::uuid,
         '00000000-0000-0000-0000-00000000a001', 'mindset', 'shown', 'test', 'nearby'
  from generate_series(1, 7) g;
-- One tap on each of three Suggestions, one "somewhere else" Completion, one undone Completion (not counted).
insert into bestie.place_taps (suggestion_id, member_id)
  select ('00000000-0000-0000-0000-00000000e0' || lpad(g::text, 2, '0'))::uuid,
         ('00000000-0000-0000-0000-00000000b0' || lpad(g::text, 2, '0'))::uuid from generate_series(1, 3) g;
-- Repeat taps on the search link: Suggestion 1 gets 2 more (3 rows in all), Suggestion 2 gets 1 more. Each still counts once.
insert into bestie.place_taps (suggestion_id, member_id)
  select '00000000-0000-0000-0000-00000000e001'::uuid, '00000000-0000-0000-0000-00000000b001'::uuid from generate_series(1, 2)
  union all select '00000000-0000-0000-0000-00000000e002'::uuid, '00000000-0000-0000-0000-00000000b002'::uuid;
insert into bestie.completions (member_id, suggestion_id, proof_kind, went_elsewhere) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000e001', 'tick', true);
insert into bestie.completions (member_id, suggestion_id, proof_kind, went_elsewhere, undone_at) values
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000e002', 'tick', true, now());

create temp table demand as
with s as (
  select s.id, s.member_id, ci.title as activity, coalesce(k.area, 'Unknown') as area,
    to_char(date_trunc('week', s.created_at at time zone 'Asia/Dubai'), 'YYYY-MM-DD') as week_start,
    (select count(distinct (t.suggestion_id, coalesce(t.place_id::text, 'search'))) from bestie.place_taps t where t.suggestion_id = s.id) as taps,
    (select count(*) from bestie.completions c
      where c.suggestion_id = s.id and c.undone_at is null and (c.went_place_id is not null or c.went_elsewhere)) as went
  from bestie.suggestions s
  join bestie.catalogue_items ci on ci.id = s.catalogue_item_id
  left join bestie.check_ins k on k.id = s.check_in_id
  where s.place_scope is not null
    and s.outcome in ('shown', 'accepted', 'completed')
    and s.created_at >= (date_trunc('week', now() at time zone 'Asia/Dubai') - ((4 - 1) * interval '1 week')) at time zone 'Asia/Dubai'
)
select week_start, activity, area, count(*) as shown, sum(taps) as taps, sum(went) as went,
  count(distinct member_id) as members
from s
group by week_start, activity, area
order by week_start desc, activity, area;
grant select on demand to public;
select pg_temp.check((select count(*) from demand where activity = 'Demand Yoga') = 2, 'demand returns one row per activity and area cell');
select pg_temp.check((select members from demand where area = 'Jumeirah') = 5, 'a cell with 5 distinct Members counts 5 Members');
select pg_temp.check((select shown from demand where area = 'Jumeirah') = 5, 'the full cell counts 5 shown');
select pg_temp.check((select taps from demand where area = 'Jumeirah') = 3, 'the full cell counts its 3 taps (repeat taps on the same venue or search link count once per Suggestion)');
select pg_temp.check((select went from demand where area = 'Jumeirah') = 1, 'the full cell counts 1 went (the undone Completion is left out)');
select pg_temp.check((select members from demand where area = 'Marina') = 2, 'the small cell reports 2 Members (the app floors it to null)');
select pg_temp.check((select bool_and(week_start ~ '^\d{4}-\d{2}-\d{2}$' and extract(isodow from week_start::date) = 1) from demand), 'week_start is a Monday as YYYY-MM-DD');

-- Stale prices: one never checked, one checked 60 days ago, one fresh, one unapproved.
insert into bestie.places (id, source, source_id, name, lat, lng, area, status) values
  ('00000000-0000-0000-0000-00000000f001', 'manual', 'pd-1', 'Never Checked Studio', 25.2, 55.2, 'Jumeirah', 'approved'),
  ('00000000-0000-0000-0000-00000000f002', 'manual', 'pd-2', 'Old Price Studio', 25.2, 55.2, 'Jumeirah', 'approved'),
  ('00000000-0000-0000-0000-00000000f003', 'manual', 'pd-3', 'Fresh Studio', 25.2, 55.2, 'Jumeirah', 'approved'),
  ('00000000-0000-0000-0000-00000000f004', 'manual', 'pd-4', 'Pending Studio', 25.2, 55.2, 'Jumeirah', 'pending');
insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, status, price_checked_at) values
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000a001', 10, 20, 'approved', null),
  ('00000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-00000000a001', 10, 20, 'approved', now() - interval '60 days'),
  ('00000000-0000-0000-0000-00000000f003', '00000000-0000-0000-0000-00000000a001', 10, 20, 'approved', now() - interval '5 days'),
  ('00000000-0000-0000-0000-00000000f004', '00000000-0000-0000-0000-00000000a001', 10, 20, 'approved', null);
create temp table stale as
select pl.id as place_id, pl.name as place_name, ci.title as activity, pa.price_checked_at,
  case when pa.price_checked_at is null then null
    else floor(extract(epoch from (now() - pa.price_checked_at)) / 86400)::int end as days
from bestie.place_activities pa
join bestie.places pl on pl.id = pa.place_id and pl.status = 'approved'
join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
where pa.status = 'approved'
  and (pa.price_checked_at is null or pa.price_checked_at < now() - interval '45 days')
order by pa.price_checked_at asc nulls first, pl.name, ci.title;
grant select on stale to public;
select pg_temp.check((select count(*) from stale where activity = 'Demand Yoga') = 2, 'stale lists the never-checked and the 60-day-old approved price only (not fresh, not unapproved)');
select pg_temp.check((select place_name from stale where activity = 'Demand Yoga' order by price_checked_at asc nulls first limit 1) = 'Never Checked Studio', 'a null price_checked_at is listed first');
select pg_temp.check((select days is null from stale where place_name = 'Never Checked Studio'), 'never checked has null days');
select pg_temp.check((select days = 60 from stale where place_name = 'Old Price Studio'), 'the old price is 60 days old');
reset role;
do $$ begin raise notice 'PLACE DEMAND TESTS PASSED'; end $$;
rollback;
