-- Focus and Status (spec 2026-12-24): the Pillars she picks at Check-in, and the rank of a choice. Columns only, additive.
-- focus is null for a Check-in without one (history, and the old app). goal stays for history.

set local lock_timeout = '5s';

-- A check cannot hold a subquery, so the no-repeats rule is a function. A null element counts as a repeat.
create function bestie.distinct_pillars(p bestie.pillar[]) returns boolean
  language sql immutable set search_path = '' as $$
  select cardinality(p) = (select count(distinct x) from unnest(p) x)
$$;
revoke execute on function bestie.distinct_pillars(bestie.pillar[]) from public, anon, authenticated;
grant execute on function bestie.distinct_pillars(bestie.pillar[]) to service_role;

alter table bestie.check_ins
  add column focus bestie.pillar[],
  add constraint check_ins_focus_check check (cardinality(focus) between 1 and 4 and bestie.distinct_pillars(focus));
comment on column bestie.check_ins.focus is 'The Pillars she asked for, in the order she tapped them.';

alter table bestie.suggestions
  add column choice_rank smallint check (choice_rank between 1 and 3);
comment on column bestie.suggestions.choice_rank is 'Set on the choices offered for a single Pillar, 1 first.';
