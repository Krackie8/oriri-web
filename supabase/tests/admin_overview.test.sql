-- Admin foundation, Task 4: the Overview query (OVERVIEW_SQL in supabase/functions/admin/overviewQuery.ts).
-- The twin pipes this file through stdin, so the exact statement is embedded below;
-- supabase/functions/admin/overviewQuery.test.ts checks it is identical to the TypeScript string.
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'not ok - %', label; end if;
  raise notice 'ok - %', label;
end $$;

begin;
-- Clear Members other test files left behind; it all rolls back.
delete from bestie.members;

-- Dates are relative to the Dubai date, so this does not rot. d(n) = noon Dubai time, n Dubai days ago.
create or replace function pg_temp.d(n int) returns timestamptz language sql stable as $$
  select (((now() at time zone 'Asia/Dubai')::date - n)::timestamp + interval '12 hours') at time zone 'Asia/Dubai'
$$;
-- 21:00 UTC on Dubai day (today - n - 1) is 01:00 on Dubai day (today - n): the UTC date is a day earlier.
create or replace function pg_temp.utc_edge(n int) returns timestamptz language sql stable as $$
  select (((now() at time zone 'Asia/Dubai')::date - n)::timestamp - interval '3 hours') at time zone 'UTC'
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000a0001', 'a@example.test'),
  ('00000000-0000-0000-0000-0000000a0002', 'b@example.test'),
  ('00000000-0000-0000-0000-0000000a0003', 'c@example.test'),
  ('00000000-0000-0000-0000-0000000a0004', 'Admin@Example.test'),
  ('00000000-0000-0000-0000-0000000a0005', 'Test@Example.test'),
  ('00000000-0000-0000-0000-0000000a0006', 'e6@example.test'),
  ('00000000-0000-0000-0000-0000000a0007', 'e7@example.test'),
  ('00000000-0000-0000-0000-0000000a0008', 'e29@example.test'),
  ('00000000-0000-0000-0000-0000000a0009', 'e30@example.test'),
  ('00000000-0000-0000-0000-0000000a000a', 'edge@example.test'),
  ('00000000-0000-0000-0000-0000000a000b', 'adminonly@example.test'), -- an admin who is not a Member
  ('00000000-0000-0000-0000-0000000a000c', 'new0@example.test'),
  ('00000000-0000-0000-0000-0000000a000d', 'new1@example.test');
-- a 3 days, b 20, c 40; e6 6 days, e7 7, e29 29, e30 30; edge = 01:00 Dubai 6 days ago (UTC date: 7 days ago).
-- admin (by id) and test (by email) are excluded from the counts.
insert into bestie.members (id, created_at) values
  ('00000000-0000-0000-0000-0000000a0001', pg_temp.d(3)),
  ('00000000-0000-0000-0000-0000000a0002', pg_temp.d(20)),
  ('00000000-0000-0000-0000-0000000a0003', pg_temp.d(40)),
  ('00000000-0000-0000-0000-0000000a0004', now()),
  ('00000000-0000-0000-0000-0000000a0005', now()),
  ('00000000-0000-0000-0000-0000000a0006', pg_temp.d(6)),
  ('00000000-0000-0000-0000-0000000a0007', pg_temp.d(7)),
  ('00000000-0000-0000-0000-0000000a0008', pg_temp.d(29)),
  ('00000000-0000-0000-0000-0000000a0009', pg_temp.d(30)),
  ('00000000-0000-0000-0000-0000000a000a', pg_temp.utc_edge(6)),
  ('00000000-0000-0000-0000-0000000a000c', pg_temp.d(0)),  -- joined today: too new for day 2
  ('00000000-0000-0000-0000-0000000a000d', pg_temp.d(1));  -- joined yesterday: day 2 is today
-- Active: a (twice, counts once), b, e6 (6 days) and edge (UTC date 7 days ago, Dubai 6). Not: c (10), e7 (7), the excluded.
insert into bestie.check_ins (member_id, energy, time_min, budget_aed, created_at) values
  ('00000000-0000-0000-0000-0000000a0001', 'low', 60, 0, pg_temp.d(1)),
  ('00000000-0000-0000-0000-0000000a0001', 'low', 60, 0, pg_temp.d(2)),
  ('00000000-0000-0000-0000-0000000a0002', 'low', 60, 0, pg_temp.d(5)),
  ('00000000-0000-0000-0000-0000000a0003', 'low', 60, 0, pg_temp.d(10)),
  ('00000000-0000-0000-0000-0000000a0004', 'low', 60, 0, pg_temp.d(1)),
  ('00000000-0000-0000-0000-0000000a0005', 'low', 60, 0, pg_temp.d(1)),
  ('00000000-0000-0000-0000-0000000a0006', 'low', 60, 0, pg_temp.d(6)),
  ('00000000-0000-0000-0000-0000000a0007', 'low', 60, 0, pg_temp.d(7)),
  ('00000000-0000-0000-0000-0000000a000a', 'low', 60, 0, pg_temp.utc_edge(6)),
  -- Today: a (counts), the excluded a0004 (does not).
  ('00000000-0000-0000-0000-0000000a0001', 'low', 60, 0, pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000a0004', 'low', 60, 0, pg_temp.d(0)),
  -- Returning: day 2 is the Dubai day after joining, day 7 is six days after. e6 (joined 6 days ago) checks in today:
  -- its day 7, but it is too new to count. e7 (joined 7 days ago) checks in yesterday: its day 7. edge joined at 01:00 Dubai
  -- (UTC date a day earlier) and checks in on Dubai day 2 (not the UTC one).
  ('00000000-0000-0000-0000-0000000a0006', 'low', 60, 0, pg_temp.d(5)),
  ('00000000-0000-0000-0000-0000000a0006', 'low', 60, 0, pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000a0007', 'low', 60, 0, pg_temp.d(1)),
  ('00000000-0000-0000-0000-0000000a000a', 'low', 60, 0, pg_temp.d(5)),
  -- b (joined 20 days ago): days 2 and 7. c (40): day 2 only. e29: day 7 only. e30: neither.
  ('00000000-0000-0000-0000-0000000a0002', 'low', 60, 0, pg_temp.d(19)),
  ('00000000-0000-0000-0000-0000000a0002', 'low', 60, 0, pg_temp.d(14)),
  ('00000000-0000-0000-0000-0000000a0003', 'low', 60, 0, pg_temp.d(39)),
  ('00000000-0000-0000-0000-0000000a0008', 'low', 60, 0, pg_temp.d(23)),
  -- new1 (joined yesterday) checks in today: its day 2. e30's only Check-in is exactly 7 days ago: not in active_week.
  ('00000000-0000-0000-0000-0000000a000d', 'low', 60, 0, pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000a0009', 'low', 60, 0, pg_temp.d(7));

-- Rings today: a full, b big, e6 light, e7 full, the admin big (excluded). c's big day was yesterday.
insert into bestie.closed_days (member_id, day, grade, closed_at) values
  ('00000000-0000-0000-0000-0000000a0001', (now() at time zone 'Asia/Dubai')::date, 'full', pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000a0002', (now() at time zone 'Asia/Dubai')::date, 'big', pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000a0006', (now() at time zone 'Asia/Dubai')::date, 'light', pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000a0007', (now() at time zone 'Asia/Dubai')::date, 'full', pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000a0004', (now() at time zone 'Asia/Dubai')::date, 'big', pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000a0003', (now() at time zone 'Asia/Dubai')::date - 1, 'big', pg_temp.d(1));

-- First breath. Offered: a, b, e6, edge (joined in the last 30 days), c (joined 40 days ago) and the admin (excluded).
update bestie.members set first_breath_offered_at = now() where id in (
  '00000000-0000-0000-0000-0000000a0001', '00000000-0000-0000-0000-0000000a0002', '00000000-0000-0000-0000-0000000a0006',
  '00000000-0000-0000-0000-0000000a000a', '00000000-0000-0000-0000-0000000a0003', '00000000-0000-0000-0000-0000000a0004');
-- Done: a and e6 (live), c (too old), b (undone, so not done). Each gets one plan, one firstbreath Suggestion, one Completion.
create or replace function pg_temp.breath(who uuid, undone boolean) returns void language plpgsql as $$
declare ci uuid; plan uuid; sug uuid;
begin
  select id into ci from bestie.check_ins where member_id = who limit 1;
  insert into bestie.day_plans (member_id, check_in_id, plan_date) values (who, ci, (now() at time zone 'Asia/Dubai')::date) returning id into plan;
  insert into bestie.suggestions (member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, outcome, engine_version)
    values (who, plan, ci, (select id from bestie.catalogue_items where slug = 'firstbreath'), 'mindset', 'completed', 'bestie-7') returning id into sug;
  insert into bestie.completions (member_id, suggestion_id, proof_kind, undone_at)
    values (who, sug, 'tick', case when undone then now() end);
end $$;
select pg_temp.breath('00000000-0000-0000-0000-0000000a0001', false);
select pg_temp.breath('00000000-0000-0000-0000-0000000a0006', false);
select pg_temp.breath('00000000-0000-0000-0000-0000000a0003', false);
select pg_temp.breath('00000000-0000-0000-0000-0000000a0002', true);

-- Hours with Bestie: n Completions of one item for a Member at a time, each on its own Suggestion (on a replaced plan).
create or replace function pg_temp.did(who uuid, item text, n int, at timestamptz, undone boolean) returns void language plpgsql as $$
declare ci uuid; plan uuid; sug uuid;
begin
  select id into ci from bestie.check_ins where member_id = who limit 1;
  insert into bestie.day_plans (member_id, check_in_id, plan_date, status) values (who, ci, (at at time zone 'Asia/Dubai')::date, 'replaced') returning id into plan;
  for k in 1..n loop
    insert into bestie.suggestions (member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, outcome, engine_version)
      values (who, plan, ci, (select id from bestie.catalogue_items where slug = item), (select pillars[1] from bestie.catalogue_items where slug = item),
              'completed', 'bestie-7') returning id into sug;
    insert into bestie.completions (member_id, suggestion_id, proof_kind, completed_at, undone_at)
      values (who, sug, 'tick', at, case when undone then at end);
  end loop;
end $$;
-- After the launch (10 days ago): a 30 walks (600 min, plus her first breath, left out); b 29 walks (580) and one undone walk;
-- c one fridge (10). Before it: b 2 walks (40). The excluded admin: 40 walks.
select pg_temp.did('00000000-0000-0000-0000-0000000a0001', 'walk', 30, pg_temp.d(1), false);
select pg_temp.did('00000000-0000-0000-0000-0000000a0002', 'walk', 29, pg_temp.d(1), false);
select pg_temp.did('00000000-0000-0000-0000-0000000a0002', 'walk', 1, pg_temp.d(2), true);
select pg_temp.did('00000000-0000-0000-0000-0000000a0002', 'walk', 2, pg_temp.d(12), false);
select pg_temp.did('00000000-0000-0000-0000-0000000a0003', 'fridge', 1, pg_temp.d(2), false);
select pg_temp.did('00000000-0000-0000-0000-0000000a0004', 'walk', 40, pg_temp.d(1), false);
select pg_temp.check((select duration_min from bestie.catalogue_items where slug = 'walk') = 20
  and (select duration_min from bestie.catalogue_items where slug = 'fridge') = 10, 'walk is 20 minutes, fridge 10');

prepare q(uuid[], text[], timestamptz) as
with d as (
  select (now() at time zone 'Asia/Dubai')::date as today
), counted as (
  select m.id, lower(u.email) as email, (m.created_at at time zone 'Asia/Dubai')::date as joined,
    m.created_at < $3::timestamptz as before_launch, m.first_breath_offered_at is not null as offered
  from bestie.members m
  join auth.users u on u.id = m.id
  where m.id <> all($1::uuid[])
    and lower(coalesce(u.email, '')) <> all($2::text[])
), returning_members as (
  select counted.before_launch, counted.joined <= d.today - 1 as day2_base, counted.joined <= d.today - 7 as day7_base,
    exists (select 1 from bestie.check_ins c where c.member_id = counted.id
      and (c.created_at at time zone 'Asia/Dubai')::date = counted.joined + 1) as day2,
    exists (select 1 from bestie.check_ins c where c.member_id = counted.id
      and (c.created_at at time zone 'Asia/Dubai')::date = counted.joined + 6) as day7
  from counted, d
), member_minutes as (
  select co.member_id, sum(ci.duration_min) as minutes
  from bestie.completions co
  join counted on counted.id = co.member_id
  join bestie.suggestions s on s.id = co.suggestion_id
  join bestie.catalogue_items ci on ci.id = s.catalogue_item_id
  where co.undone_at is null and ci.slug is distinct from 'firstbreath' and co.completed_at >= $3::timestamptz
  group by co.member_id
)
select
  (select count(*) from counted) as members_total,
  (select count(*) from counted, d where joined > d.today - 7) as members_week,
  (select count(*) from counted, d where joined > d.today - 30) as members_month,
  (select count(distinct c.member_id) from bestie.check_ins c join counted on counted.id = c.member_id, d
    where (c.created_at at time zone 'Asia/Dubai')::date > d.today - 7) as active_week,
  (select count(distinct c.member_id) from bestie.check_ins c join counted on counted.id = c.member_id, d
    where (c.created_at at time zone 'Asia/Dubai')::date = d.today) as active_today,
  (select count(*) from bestie.closed_days cd join counted on counted.id = cd.member_id, d
    where cd.day = d.today and cd.grade = 'light') as rings_light,
  (select count(*) from bestie.closed_days cd join counted on counted.id = cd.member_id, d
    where cd.day = d.today and cd.grade = 'full') as rings_full,
  (select count(*) from bestie.closed_days cd join counted on counted.id = cd.member_id, d
    where cd.day = d.today and cd.grade = 'big') as rings_big,
  (select count(*) from counted, d where joined > d.today - 30 and offered) as first_breath_offered,
  (select count(*) from counted, d where joined > d.today - 30 and exists (
    select 1 from bestie.completions co
    join bestie.suggestions s on s.id = co.suggestion_id
    join bestie.catalogue_items ci on ci.id = s.catalogue_item_id
    where co.member_id = counted.id and co.undone_at is null and ci.slug = 'firstbreath')) as first_breath_done,
  (select count(*) from returning_members where before_launch) as returning_before_joined,
  (select count(*) from returning_members where before_launch and day2_base) as returning_before_day2_base,
  (select count(*) from returning_members where before_launch and day2_base and day2) as returning_before_day2,
  (select count(*) from returning_members where before_launch and day7_base) as returning_before_day7_base,
  (select count(*) from returning_members where before_launch and day7_base and day7) as returning_before_day7,
  (select count(*) from returning_members where not before_launch) as returning_after_joined,
  (select count(*) from returning_members where not before_launch and day2_base) as returning_after_day2_base,
  (select count(*) from returning_members where not before_launch and day2_base and day2) as returning_after_day2,
  (select count(*) from returning_members where not before_launch and day7_base) as returning_after_day7_base,
  (select count(*) from returning_members where not before_launch and day7_base and day7) as returning_after_day7,
  (select coalesce(sum(minutes), 0) from member_minutes) as hours_total_minutes,
  (select count(*) from member_minutes where minutes >= 600) as hours_members_10h,
  (select coalesce(array_agg(email) filter (where email is not null), '{}'::text[]) from (
    select lower(u.email) as email from bestie.members m join auth.users u on u.id = m.id
    union
    select lower(email) from auth.users where id = any($1::uuid[])
  ) everyone) as non_lead_emails;

-- The launch is 10 days ago: b, c, e29 and e30 joined before it; a, e6, e7 and edge after.
create temp table r as execute q(
  array['00000000-0000-0000-0000-0000000a0004', '00000000-0000-0000-0000-0000000a000b']::uuid[],
  array['test@example.test']::text[],
  pg_temp.d(10)
);

select pg_temp.check((select count(*) from r) = 1, 'one row');
select pg_temp.check((select members_total from r) = 10, 'members_total leaves out the excluded id and email');
select pg_temp.check((select members_week from r) = 5,
  'members_week: 3, 6 days ago, the 01:00 Dubai edge, today and yesterday count; 7 days ago does not');
select pg_temp.check((select members_month from r) = 8,
  'members_month: 29 days counts, 30 days and 40 days do not');
select pg_temp.check((select active_week from r) = 6,
  'active_week: 6 days ago counts, 7 days ago only through e7 yesterday (and a Check-in exactly 7 days ago does not count); the Dubai-day edge counts; excluded do not');
select pg_temp.check((select active_today from r) = 3,
  'active_today: a, e6 and new1 checked in today; yesterday and the excluded do not count');
select pg_temp.check(
  (select non_lead_emails from r) @> array['a@example.test', 'c@example.test', 'e30@example.test', 'admin@example.test', 'test@example.test', 'adminonly@example.test'],
  'non_lead_emails has every Member, the excluded Members and the admin even when not a Member');
select pg_temp.check(not ((select non_lead_emails from r) @> array['nobody@example.test']), 'non_lead_emails has no stranger');

-- Nothing excluded: the empty arrays are fine and every Member counts, with no admin-only email.
select pg_temp.check((select rings_light from r) = 1, 'rings_light: e6 today');
select pg_temp.check((select rings_full from r) = 2, 'rings_full: a and e7 today');
select pg_temp.check((select rings_big from r) = 1, 'rings_big: b today; the excluded admin and c yesterday do not count');
select pg_temp.check((select first_breath_offered from r) = 4,
  'first_breath_offered: joined in the last 30 days and offered; not c (too old), not the excluded admin');
select pg_temp.check((select first_breath_done from r) = 2,
  'first_breath_done: a and e6 live; b undone and c too old do not count');
select pg_temp.check((select returning_before_joined from r) = 4, 'before the launch: b, c, e29, e30 joined');
select pg_temp.check((select returning_before_day2_base from r) = 4, 'before day 2 base: all four joined at least a day ago');
select pg_temp.check((select returning_before_day2 from r) = 2, 'before day 2: b and c');
select pg_temp.check((select returning_before_day7_base from r) = 4, 'before day 7 base: all four');
select pg_temp.check((select returning_before_day7 from r) = 2, 'before day 7: b and e29');
select pg_temp.check((select returning_after_joined from r) = 6, 'after the launch: a, e6, e7, edge, new0, new1 joined');
select pg_temp.check((select returning_after_day2_base from r) = 5, 'after day 2 base: new0 (joined today) is left out, new1 (yesterday) is in');
select pg_temp.check((select returning_after_day2 from r) = 4, 'after day 2: a, e6, edge (Dubai day, not the UTC date) and new1 (day 2 is today)');
select pg_temp.check((select returning_after_day7_base from r) = 1, 'after day 7 base: e7 (7 days ago) only; e6 (6 days ago) is left out');
select pg_temp.check((select returning_after_day7 from r) = 1, 'after day 7: e7; e6 checked in on its day 7 but is not in the base');
select pg_temp.check((select hours_total_minutes from r) = 1190,
  'hours_total_minutes: a 600 + b 580 + c 10 since the launch; not the first breath, b''s undone walk or walks before the launch, nor the excluded admin');
select pg_temp.check((select hours_members_10h from r) = 1, 'hours_members_10h: a at exactly 600 minutes; b at 580 is not');

-- A launch in the future: everybody is before it. A launch long ago: everybody is after it.
create temp table r3 as execute q(array[]::uuid[], array[]::text[], now() + interval '1 day');
select pg_temp.check((select returning_after_joined from r3) = 0 and (select returning_before_joined from r3) = 12, 'future launch: all before');
select pg_temp.check((select hours_total_minutes from r3) = 0 and (select hours_members_10h from r3) = 0, 'future launch: no hours yet');
create temp table r4 as execute q(array[]::uuid[], array[]::text[], now() - interval '100 days');
select pg_temp.check((select returning_before_joined from r4) = 0 and (select returning_after_joined from r4) = 12, 'old launch: all after');
select pg_temp.check((select hours_total_minutes from r4) = 2030 and (select hours_members_10h from r4) = 3,
  'old launch, nothing excluded: b''s earlier walks count (620, so 10 hours) and so does the admin (800)');

create temp table r2 as execute q(array[]::uuid[], array[]::text[], now());
select pg_temp.check((select members_total from r2) = 12, 'with nothing excluded all 12 count');
-- No Members at all: every count is 0, one row.
delete from bestie.members;
create temp table r5 as execute q(array[]::uuid[], array[]::text[], now());
select pg_temp.check((select count(*) from r5) = 1 and (select rings_light + first_breath_done + returning_before_joined + returning_after_day7 + returning_after_day2_base + returning_before_day7_base + hours_total_minutes + hours_members_10h from r5) = 0, 'no Members: one row of zeros');
select pg_temp.check(not ((select non_lead_emails from r2) @> array['adminonly@example.test']), 'with no ids, a non-Member is not in non_lead_emails');

rollback;
