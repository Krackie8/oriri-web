/**
 * The one read-only statement behind the Overview's Member numbers.
 * $1::uuid[] = user ids to leave out (admins), $2::text[] = lowercase emails to leave out (test emails),
 * $3::timestamptz = the game's launch (GAME_LAUNCH): Members who joined before it are the "before" cohort.
 * Days are Dubai days: "this week" is the last 7 including today, "this month" the last 30, "today" today.
 * rings_*: today's closed days by grade. first_breath_*: Members joined in the last 30 days who were offered / did the
 * first breath. returning_*: Check-in on the Dubai day after joining (day 2) and six days after (day 7), each counted
 * only inside its base: day2_base = joined at least 1 day ago (day 2 is today or earlier), day7_base = joined at least 7 days ago.
 * hours_*: live Completion minutes on or after the launch, the first breath left out (Admin-only; never sent to a Member):
 * the total over Members, and how many Members have 600 minutes (10 hours) or more.
 * non_lead_emails = every Member's email (nothing excluded) plus the excluded ids' emails (admins): none of them is a lead.
 * supabase/tests/admin_overview.test.sql embeds this text unchanged; overviewQuery.test.ts keeps them identical.
 */
export const OVERVIEW_SQL = `with d as (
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
  ) everyone) as non_lead_emails`
