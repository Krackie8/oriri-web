-- DEC-038 morning push nudge: the two tables, the statements the Member function's reminder store runs
-- (supabase/functions/server/index.tsx, postgresReminderStore), and the nudge function's statements
-- (supabase/functions/nudge/nudgeQuery.ts, embedded unchanged), all run as service_role.
\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'not ok - %', label; end if;
  raise notice 'ok - %', label;
end $$;
-- Noon Dubai, n Dubai days ago.
create or replace function pg_temp.d(n int) returns timestamptz language sql stable as $$
  select (((now() at time zone 'Asia/Dubai')::date - n)::timestamp + interval '12 hours') at time zone 'Asia/Dubai'
$$;
create or replace function pg_temp.today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Dubai')::date
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000e0001', 'due@example.test'),
  ('00000000-0000-0000-0000-0000000e0002', 'saidno@example.test'),
  ('00000000-0000-0000-0000-0000000e0003', 'today@example.test'),
  ('00000000-0000-0000-0000-0000000e0004', 'sent@example.test'),
  ('00000000-0000-0000-0000-0000000e0005', 'nobrowser@example.test'),
  ('00000000-0000-0000-0000-0000000e0006', 'never@example.test');
insert into bestie.members (id, city, adult_confirmed_at)
select id, 'dubai', now() from auth.users where email like '%@example.test' and id::text like '00000000-0000-0000-0000-0000000e000%';

-- 1. Closed to the browser roles.
do $$ begin
  set local role anon;
  begin
    perform 1 from bestie.push_subscriptions;
    raise exception 'not ok - anon read push_subscriptions';
  exception when insufficient_privilege then raise notice 'ok - anon cannot read push_subscriptions';
  end;
  reset role;
end $$;
do $$ begin
  set local role authenticated;
  begin
    perform 1 from bestie.push_sends;
    raise exception 'not ok - authenticated read push_sends';
  exception when insufficient_privilege then raise notice 'ok - authenticated cannot read push_sends';
  end;
  reset role;
end $$;

-- 2. The reminder store, as it runs.
set local role service_role;
-- saveSubscription: insert, then the same endpoint for another Member moves to her.
insert into bestie.push_subscriptions (member_id, endpoint, p256dh, auth)
values ('00000000-0000-0000-0000-0000000e0002', 'https://push.example.test/shared', 'k1', 'a1')
on conflict (endpoint) do update
  set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth, failures = 0;
insert into bestie.push_subscriptions (member_id, endpoint, p256dh, auth)
values ('00000000-0000-0000-0000-0000000e0001', 'https://push.example.test/shared', 'k2', 'a2')
on conflict (endpoint) do update
  set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth, failures = 0;
select pg_temp.check((select count(*) from bestie.push_subscriptions where endpoint = 'https://push.example.test/shared') = 1
  and (select member_id from bestie.push_subscriptions where endpoint = 'https://push.example.test/shared') = '00000000-0000-0000-0000-0000000e0001'
  and (select p256dh from bestie.push_subscriptions where endpoint = 'https://push.example.test/shared') = 'k2',
  'a browser saved again for another Member moves to her with the new keys');
-- An http endpoint is refused by the table.
do $$ begin
  begin
    insert into bestie.push_subscriptions (member_id, endpoint, p256dh, auth)
    values ('00000000-0000-0000-0000-0000000e0001', 'http://push.example.test/plain', 'k', 'a');
    raise exception 'not ok - http endpoint accepted';
  exception when check_violation then raise notice 'ok - an http endpoint is refused';
  end;
end $$;
-- removeSubscriptions with one endpoint, then with none (all of hers).
insert into bestie.push_subscriptions (member_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-0000000e0005', 'https://push.example.test/x1', 'k', 'a'),
  ('00000000-0000-0000-0000-0000000e0005', 'https://push.example.test/x2', 'k', 'a');
delete from bestie.push_subscriptions
where member_id = '00000000-0000-0000-0000-0000000e0005' and ('https://push.example.test/x1'::text is null or endpoint = 'https://push.example.test/x1'::text);
select pg_temp.check((select count(*)::int from bestie.push_subscriptions where member_id = '00000000-0000-0000-0000-0000000e0005') = 1,
  'removing one endpoint leaves her other browser');
delete from bestie.push_subscriptions
where member_id = '00000000-0000-0000-0000-0000000e0005' and (null::text is null or endpoint = null::text);
select pg_temp.check((select count(*)::int from bestie.push_subscriptions where member_id = '00000000-0000-0000-0000-0000000e0005') = 0,
  'removing with no endpoint clears all of hers');
-- addPushConsent.
insert into bestie.consents (member_id, purpose, version, granted, recorded_at)
values ('00000000-0000-0000-0000-0000000e0005', 'push', '2026-11-30', true, now());
select pg_temp.check((select count(*) from bestie.consents where member_id = '00000000-0000-0000-0000-0000000e0005' and purpose = 'push') = 1,
  'the reminder records a push consent row');

-- 3. Who the nudge is for today.
-- e1: push yes, a browser, last check-in yesterday: due.
-- e2: push yes then no: not due.     e3: checked in today: not due.
-- e4: already sent today: not due.   e5: push yes but no browser: not listed.
-- e6: push yes, a browser, never checked in: listed with no last day.
insert into bestie.consents (member_id, purpose, version, granted, recorded_at) values
  ('00000000-0000-0000-0000-0000000e0001', 'push', 'v', true, pg_temp.d(5)),
  ('00000000-0000-0000-0000-0000000e0002', 'push', 'v', true, pg_temp.d(5)),
  ('00000000-0000-0000-0000-0000000e0002', 'push', 'v', false, pg_temp.d(1)),
  ('00000000-0000-0000-0000-0000000e0003', 'push', 'v', true, pg_temp.d(5)),
  ('00000000-0000-0000-0000-0000000e0004', 'push', 'v', true, pg_temp.d(5)),
  ('00000000-0000-0000-0000-0000000e0006', 'push', 'v', true, pg_temp.d(5));
insert into bestie.push_subscriptions (member_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-0000000e0001', 'https://push.example.test/e1b', 'k', 'a'),
  ('00000000-0000-0000-0000-0000000e0002', 'https://push.example.test/e2', 'k', 'a'),
  ('00000000-0000-0000-0000-0000000e0003', 'https://push.example.test/e3', 'k', 'a'),
  ('00000000-0000-0000-0000-0000000e0004', 'https://push.example.test/e4', 'k', 'a'),
  ('00000000-0000-0000-0000-0000000e0006', 'https://push.example.test/e6', 'k', 'a');
insert into bestie.check_ins (member_id, energy, time_min, budget_aed, created_at) values
  ('00000000-0000-0000-0000-0000000e0001', 'low', 30, 0, pg_temp.d(3)),
  ('00000000-0000-0000-0000-0000000e0001', 'low', 30, 0, pg_temp.d(1)),
  ('00000000-0000-0000-0000-0000000e0003', 'low', 30, 0, pg_temp.d(0)),
  ('00000000-0000-0000-0000-0000000e0004', 'low', 30, 0, pg_temp.d(2));
insert into bestie.push_sends (member_id, sent_on, kind) values ('00000000-0000-0000-0000-0000000e0004', pg_temp.today(), 'daily');

prepare cands(date) as
select s.id, s.member_id, s.endpoint, s.p256dh, s.auth,
  (select to_char(max((c.created_at at time zone 'Asia/Dubai')::date), 'YYYY-MM-DD')
     from bestie.check_ins c where c.member_id = s.member_id) as last_day
from bestie.push_subscriptions s
where (select k.granted from bestie.consents k
       where k.member_id = s.member_id and k.purpose = 'push'
       order by k.recorded_at desc, k.id limit 1) is true
  and not exists (select 1 from bestie.check_ins c
                  where c.member_id = s.member_id and (c.created_at at time zone 'Asia/Dubai')::date = $1::date)
  and not exists (select 1 from bestie.push_sends p where p.member_id = s.member_id and p.sent_on = $1::date)
order by s.member_id, s.created_at;
create temp table c as execute cands(pg_temp.today());
select pg_temp.check((select array_agg(member_id::text order by member_id) from (select distinct member_id from c) x)
  = array['00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000e0006'],
  'only e1 (due) and e6 (never checked in) are listed: a later no, a check-in today and a send today each leave her out');
select pg_temp.check((select count(*) from c where member_id = '00000000-0000-0000-0000-0000000e0001') = 2,
  'every browser of hers is listed');
select pg_temp.check((select distinct last_day from c where member_id = '00000000-0000-0000-0000-0000000e0001')
  = to_char(pg_temp.today() - 1, 'YYYY-MM-DD'), 'last_day is her latest Dubai check-in day');
select pg_temp.check((select last_day from c where member_id = '00000000-0000-0000-0000-0000000e0006') is null,
  'last_day is null when she never checked in');

-- 4. Claim once per day.
prepare claim(uuid, date, text) as
insert into bestie.push_sends (member_id, sent_on, kind) values ($1::uuid, $2::date, $3::text)
on conflict (member_id, sent_on) do nothing returning member_id;
execute claim('00000000-0000-0000-0000-0000000e0001', pg_temp.today(), 'daily');
execute claim('00000000-0000-0000-0000-0000000e0001', pg_temp.today(), 'miss_you');
select pg_temp.check((select count(*) from bestie.push_sends where member_id = '00000000-0000-0000-0000-0000000e0001') = 1
  and (select kind from bestie.push_sends where member_id = '00000000-0000-0000-0000-0000000e0001') = 'daily',
  'the first claim of the day wins; a second claim that day records nothing');
do $$ begin
  begin
    insert into bestie.push_sends (member_id, sent_on, kind) values ('00000000-0000-0000-0000-0000000e0006', current_date, 'weekly');
    raise exception 'not ok - unknown kind accepted';
  exception when check_violation then raise notice 'ok - an unknown kind is refused';
  end;
end $$;

-- 5. Recording each send's result.
prepare ok_(uuid) as
update bestie.push_subscriptions set last_ok_at = now(), failures = 0 where id = $1::uuid;
prepare failed_(uuid) as
update bestie.push_subscriptions set failures = failures + 1 where id = $1::uuid;
prepare remove_(uuid) as
delete from bestie.push_subscriptions where id = $1::uuid;
select id as e1b from bestie.push_subscriptions where endpoint = 'https://push.example.test/e1b' \gset
select id as e6 from bestie.push_subscriptions where endpoint = 'https://push.example.test/e6' \gset
execute failed_(:'e1b');
execute failed_(:'e1b');
select pg_temp.check((select failures from bestie.push_subscriptions where endpoint = 'https://push.example.test/e1b') = 2, 'a failure is counted');
execute ok_(:'e1b');
select pg_temp.check((select failures = 0 and last_ok_at is not null from bestie.push_subscriptions where endpoint = 'https://push.example.test/e1b'),
  'a success clears the count and stamps last_ok_at');
execute remove_(:'e6');
select pg_temp.check(not exists (select 1 from bestie.push_subscriptions where endpoint = 'https://push.example.test/e6'), 'a gone browser is removed');

-- 6. The lines statement runs.
prepare lines_ as
select id, body, author, goal::text as goal, pillar::text as pillar, energy::text as energy, moment,
  to_char(show_on, 'YYYY-MM-DD') as show_on
from bestie.daily_lines where is_active;
create temp table l as execute lines_;
select pg_temp.check(true, 'the lines statement runs as service_role');

rollback;
