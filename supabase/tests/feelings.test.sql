-- DEC-068: the feel columns, their check, and the exact statement postgresBestieStore.setFeel runs (index.tsx).
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'not ok - %', label; end if;
  raise notice 'ok - %', label;
end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000011a1', 'f1@example.test'), ('00000000-0000-0000-0000-0000000011a2', 'f2@example.test');
insert into bestie.members (id, home_area, adult_confirmed_at) values
  ('00000000-0000-0000-0000-0000000011a1', 'Deira', now()), ('00000000-0000-0000-0000-0000000011a2', 'Deira', now());
insert into bestie.check_ins (id, member_id, energy, time_min, budget_aed, area) values
  ('00000000-0000-0000-0000-0000000011c1', '00000000-0000-0000-0000-0000000011a1', 'low', 60, 0, 'Deira');
insert into bestie.day_plans (id, member_id, check_in_id, plan_date) values
  ('00000000-0000-0000-0000-0000000011d1', '00000000-0000-0000-0000-0000000011a1', '00000000-0000-0000-0000-0000000011c1', '2026-12-21');
insert into bestie.suggestions (id, member_id, day_plan_id, check_in_id, catalogue_item_id, pillar, engine_version)
  select '00000000-0000-0000-0000-0000000011e1', '00000000-0000-0000-0000-0000000011a1', '00000000-0000-0000-0000-0000000011d1',
         '00000000-0000-0000-0000-0000000011c1', id, 'move', 'bestie-9' from bestie.catalogue_items where slug = 'walk';

set role service_role;
select pg_temp.check((select feel is null and felt_at is null from bestie.suggestions where id = '00000000-0000-0000-0000-0000000011e1'), 'nothing said yet');
update bestie.suggestions set feel = 'loved'::text, felt_at = '2026-12-21T05:00:00Z'
  where id = '00000000-0000-0000-0000-0000000011e1' and member_id = '00000000-0000-0000-0000-0000000011a1' and (outcome <> 'not_picked' or choice_rank is not null);
select pg_temp.check((select feel = 'loved' from bestie.suggestions where id = '00000000-0000-0000-0000-0000000011e1'), 'service_role saves how it felt');
select pg_temp.check((select s.feel = 'loved' and to_json(s.felt_at) #>> '{}' like '2026-12-21T%'
  from bestie.suggestions s join bestie.day_plans d on d.id = s.day_plan_id
  where s.member_id = '00000000-0000-0000-0000-0000000011a1' and d.plan_date >= '2026-11-21' and s.catalogue_item_id is not null),
  'history carries it, and when she said it, as text');
update bestie.suggestions set feel = 'skip'::text, felt_at = now()
  where id = '00000000-0000-0000-0000-0000000011e1' and member_id = '00000000-0000-0000-0000-0000000011a2' and (outcome <> 'not_picked' or choice_rank is not null);
select pg_temp.check((select feel = 'loved' from bestie.suggestions where id = '00000000-0000-0000-0000-0000000011e1'), 'another Member cannot change it');
update bestie.suggestions set feel = null::text, felt_at = now()
  where id = '00000000-0000-0000-0000-0000000011e1' and member_id = '00000000-0000-0000-0000-0000000011a1' and (outcome <> 'not_picked' or choice_rank is not null);
select pg_temp.check((select feel is null from bestie.suggestions where id = '00000000-0000-0000-0000-0000000011e1'), 'and she can take it back');
create or replace function pg_temp.feel_unticked(rank int) returns bigint language plpgsql as $$
declare n bigint;
begin
  update bestie.suggestions set outcome = 'not_picked', choice_rank = rank where id = '00000000-0000-0000-0000-0000000011e1';
  update bestie.suggestions set feel = 'loved'::text, felt_at = now()
  where id = '00000000-0000-0000-0000-0000000011e1' and member_id = '00000000-0000-0000-0000-0000000011a1' and (outcome <> 'not_picked' or choice_rank is not null);
  get diagnostics n = row_count;
  return n;
end $$;
select pg_temp.check(pg_temp.feel_unticked(null) = 0, 'a swap option she passed on takes no feeling');
select pg_temp.check(pg_temp.feel_unticked(2) = 1, 'another recommendation for her one Pillar does, before she ticks it');
do $$ begin
  update bestie.suggestions set feel = 'meh' where id = '00000000-0000-0000-0000-0000000011e1';
  raise exception 'not ok - an unknown feeling was stored';
exception when check_violation then raise notice 'ok - an unknown feeling is refused';
end $$;
reset role;
do $$ begin
  set local role authenticated;
  update bestie.suggestions set feel = 'loved';
  raise exception 'not ok - a browser role wrote a feeling';
exception when insufficient_privilege then raise notice 'ok - a browser role cannot write it';
end $$;
