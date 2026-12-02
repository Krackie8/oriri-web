/**
 * The statements behind the morning nudge. All run as service_role.
 * NUDGE_CANDIDATES_SQL: $1::date = today (Dubai). One row per saved browser of a Member whose latest `push`
 *   Consent is a yes, who hasn't checked in today and wasn't sent anything today. last_day = the Dubai day of
 *   her latest Check-in (null if none). nudge.ts decides from last_day whether she is due.
 * NUDGE_CLAIM_SQL: $1 member, $2 day, $3 kind. Returns a row only if nothing was recorded for her that day.
 * supabase/tests/push_store.test.sql embeds these unchanged; nudgeQuery.test.ts keeps them identical.
 */
export const NUDGE_CANDIDATES_SQL = `select s.id, s.member_id, s.endpoint, s.p256dh, s.auth,
  (select to_char(max((c.created_at at time zone 'Asia/Dubai')::date), 'YYYY-MM-DD')
     from bestie.check_ins c where c.member_id = s.member_id) as last_day
from bestie.push_subscriptions s
where (select k.granted from bestie.consents k
       where k.member_id = s.member_id and k.purpose = 'push'
       order by k.recorded_at desc, k.id limit 1) is true
  and not exists (select 1 from bestie.check_ins c
                  where c.member_id = s.member_id and (c.created_at at time zone 'Asia/Dubai')::date = $1::date)
  and not exists (select 1 from bestie.push_sends p where p.member_id = s.member_id and p.sent_on = $1::date)
order by s.member_id, s.created_at`

export const NUDGE_CLAIM_SQL = `insert into bestie.push_sends (member_id, sent_on, kind) values ($1::uuid, $2::date, $3::text)
on conflict (member_id, sent_on) do nothing returning member_id`

export const NUDGE_OK_SQL = `update bestie.push_subscriptions set last_ok_at = now(), failures = 0 where id = $1::uuid`
export const NUDGE_FAILED_SQL = `update bestie.push_subscriptions set failures = failures + 1 where id = $1::uuid`
export const NUDGE_REMOVE_SQL = `delete from bestie.push_subscriptions where id = $1::uuid`

export const NUDGE_LINES_SQL = `select id, body, author, goal::text as goal, pillar::text as pillar, energy::text as energy, moment,
  to_char(show_on, 'YYYY-MM-DD') as show_on
from bestie.daily_lines where is_active`
