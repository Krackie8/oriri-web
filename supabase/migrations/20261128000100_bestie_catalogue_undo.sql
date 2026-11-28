-- Catalogue review screen (spec 2026-11-28), step 2: undo, and the Google call count. Additive only.
-- Undo never edits or deletes a log row: it appends 'undone' rows that point at the rows they take back.

set local lock_timeout = '5s';

-- ===== 1. Log columns =====

alter table bestie.catalogue_reviews drop constraint catalogue_reviews_decision_check;
alter table bestie.catalogue_reviews
  add constraint catalogue_reviews_decision_check
    check (decision in ('approved', 'edited_approved', 'rejected', 'released', 'removed', 'undone'));

alter table bestie.catalogue_reviews
  add column undoes bigint references bestie.catalogue_reviews(id),
  add column decision_group uuid,
  add constraint catalogue_reviews_undoes_rule check ((decision = 'undone') = (undoes is not null));
create index catalogue_reviews_undoes_idx on bestie.catalogue_reviews (undoes);
create index catalogue_reviews_group_idx on bestie.catalogue_reviews (decision_group);

-- Every row one decide call writes shares a group: each call is one transaction, so the transaction id names it.
create function bestie.catalogue_reviews_group() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.decision_group is null then
    new.decision_group := md5('catalogue:' || txid_current()::text)::uuid;
  end if;
  return new;
end $$;
revoke execute on function bestie.catalogue_reviews_group() from public, anon, authenticated, service_role;

create trigger catalogue_reviews_group before insert on bestie.catalogue_reviews
  for each row execute function bestie.catalogue_reviews_group();

-- ===== 2. The Google count =====
-- Calls made to Google this month, by kind, so the monthly allowance is never passed.

create table bestie.google_usage (
  month date not null,
  kind text not null check (kind in ('details', 'photo', 'map')),
  calls integer not null default 0 check (calls >= 0),
  primary key (month, kind)
);
revoke all on bestie.google_usage from public, anon, authenticated;
grant all on bestie.google_usage to service_role;
alter table bestie.google_usage enable row level security;
alter table bestie.google_usage force row level security;

-- Adds p_n to this UTC month's count only when the total stays within p_cap, in one statement.
create function bestie.reserve_google_calls(p_kind text, p_n integer, p_cap integer) returns boolean
  language plpgsql security invoker set search_path = '' as $$
declare
  v_ok boolean;
begin
  with r as (
    insert into bestie.google_usage as u (month, kind, calls)
      select date_trunc('month', now() at time zone 'utc')::date, p_kind, p_n
      where p_n > 0 and p_n <= p_cap
      on conflict (month, kind) do update set calls = u.calls + p_n
        where p_n > 0 and u.calls + p_n <= p_cap
      returning 1)
  select exists (select 1 from r) into v_ok;
  return v_ok;
end $$;

-- ===== 3. Undo =====
-- Takes back the newest decision on a target, if it is the caller's own, under two minutes old, and nothing
-- has touched the target since. Answers an expected outcome with a result, never an error.
-- Lock order is the decide functions' order: the place, then its activities by catalogue_item_id.

create function bestie.undo_catalogue_decision(p_actor uuid, p_target text, p_place uuid, p_item uuid, p_content uuid)
  returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  v_row bestie.catalogue_reviews;
  g bestie.catalogue_reviews;
  v_group bestie.catalogue_reviews[];
  v_ids bigint[];
  v_cur jsonb;
  v_k text;
  v_new jsonb;
  v_rem_at timestamptz;
  v_rem_by uuid;
  v_sig jsonb;
begin
  -- Lock the target first, so two undos (or an undo and a decision) on it queue up.
  if p_target in ('place', 'place_activity') then
    perform 1 from bestie.places where id = p_place for update;
    if p_target = 'place_activity' then
      perform 1 from bestie.place_activities where place_id = p_place and catalogue_item_id = p_item for update;
    end if;
  elsif p_target = 'event' then
    perform 1 from bestie.catalogue_items where id = p_item for update;
  elsif p_target = 'content' then
    perform 1 from bestie.content_items where id = p_content for update;
  end if;

  -- The newest decision on the target, by anyone. A bad_run rejection is never undone here.
  select r.* into v_row from bestie.catalogue_reviews r
    where r.target = p_target and r.decision <> 'undone' and r.reason is distinct from 'bad_run'
      and (p_target <> 'place' or r.place_id = p_place)
      and (p_target <> 'place_activity' or (r.place_id = p_place and r.catalogue_item_id = p_item))
      and (p_target <> 'event' or r.catalogue_item_id = p_item)
      and (p_target <> 'content' or r.content_item_id = p_content)
    order by r.id desc limit 1;
  if not found then return 'notFound'; end if;
  if exists (select 1 from bestie.catalogue_reviews u where u.undoes = v_row.id) then return 'alreadyUndone'; end if;
  -- An activity decided inside a place decision cannot be taken back alone: that would leave a pending
  -- activity under a rejected place, or an approved place with none. It escalates to the whole group,
  -- exactly as if the place row had been picked. An activity decided alone stays undoable on its own.
  if v_row.target = 'place_activity' then
    select r.* into g from bestie.catalogue_reviews r
      where r.decision_group = v_row.decision_group and r.target = 'place' and r.place_id = v_row.place_id
        and r.decision <> 'undone'
      order by r.id limit 1;
    if found then
      v_row := g;
      if exists (select 1 from bestie.catalogue_reviews u where u.undoes = v_row.id) then return 'alreadyUndone'; end if;
    end if;
  end if;
  if v_row.decided_by is distinct from p_actor then return 'notYours'; end if;
  if v_row.decided_at < now() - interval '2 minutes' or v_row.decision_group is null then return 'tooLate'; end if;

  -- What is taken back: the row, and for a place its whole group (the place and its activities).
  if v_row.target = 'place' then
    select array_agg(r order by r.id) into v_group from bestie.catalogue_reviews r
      where r.decision_group = v_row.decision_group and r.target in ('place', 'place_activity')
        and r.place_id = v_row.place_id and r.decision <> 'undone'
        and not exists (select 1 from bestie.catalogue_reviews u where u.undoes = r.id);
  else
    v_group := array[v_row];
  end if;
  select array_agg((x).id) into v_ids from unnest(v_group) x;

  if v_row.target = 'place' then
    perform 1 from bestie.place_activities
      where place_id = v_row.place_id
        and catalogue_item_id in (select (x).catalogue_item_id from unnest(v_group) x where (x).target = 'place_activity')
      order by catalogue_item_id for update;
  end if;

  -- Changed since: a later decision on the target (for a place, on its activities too), or an edited field
  -- that no longer holds what the decision wrote.
  foreach g in array v_group loop
    if exists (select 1 from bestie.catalogue_reviews l
               where l.id > g.id and l.decision_group is distinct from g.decision_group
                 and l.place_id is not distinct from g.place_id
                 and (l.target = g.target or g.target = 'place')
                 and (g.target = 'place' or (l.catalogue_item_id is not distinct from g.catalogue_item_id
                                             and l.content_item_id is not distinct from g.content_item_id))) then
      return 'changedSince';
    end if;
    if g.edits is not null then
      v_cur := case g.target
        when 'place' then (select to_jsonb(p) from bestie.places p where p.id = g.place_id)
        when 'place_activity' then (select to_jsonb(a) from bestie.place_activities a
                                    where a.place_id = g.place_id and a.catalogue_item_id = g.catalogue_item_id)
        when 'event' then (select to_jsonb(i) from bestie.catalogue_items i where i.id = g.catalogue_item_id)
      end;
      for v_k, v_new in select key, value -> 'new' from jsonb_each(g.edits) loop
        if v_k = 'signals' then
          if exists (select 1 from jsonb_array_elements(v_new) e
                     where not exists (select 1 from bestie.place_signals s
                                       where s.id = (e ->> 'id')::uuid and s.text is not distinct from e ->> 'text')) then
            return 'changedSince';
          end if;
        elsif v_k = 'ends_on' then
          if (v_cur ->> v_k)::date is distinct from (v_new #>> '{}')::date then return 'changedSince'; end if;
        elsif coalesce(v_cur -> v_k, 'null') <> coalesce(v_new, 'null') then
          return 'changedSince';
        end if;
      end loop;
    end if;
  end loop;

  -- Put everything back, then log it.
  foreach g in array v_group loop
    -- A place goes back to the review fields of its latest remaining decision, or to none.
    if g.target = 'place' then
      select r.decided_at, r.decided_by into v_rem_at, v_rem_by from bestie.catalogue_reviews r
        where r.target in ('place', 'place_activity') and r.place_id = g.place_id
          and r.decision <> 'undone' and not (r.id = any (v_ids))
          and not exists (select 1 from bestie.catalogue_reviews u where u.undoes = r.id)
        order by r.id desc limit 1;
      update bestie.places set
          name = case when g.edits ? 'name' then g.edits -> 'name' ->> 'old' else name end,
          area = case when g.edits ? 'area' then g.edits -> 'area' ->> 'old' else area end,
          status = 'pending', approved_at = null, approved_by = null,
          reviewed_at = v_rem_at, reviewed_by = v_rem_by, updated_at = now()
        where id = g.place_id;
      if g.edits ? 'signals' then
        update bestie.place_signals s set text = e ->> 'text'
          from jsonb_array_elements(g.edits -> 'signals' -> 'old') e
          where s.id = (e ->> 'id')::uuid and s.place_id = g.place_id;
      end if;
    elsif g.target = 'place_activity' then
      update bestie.place_activities set
          price_min_aed = case when g.edits ? 'price_min_aed' then (g.edits -> 'price_min_aed' -> 'old' #>> '{}')::numeric else price_min_aed end,
          price_max_aed = case when g.edits ? 'price_max_aed' then (g.edits -> 'price_max_aed' -> 'old' #>> '{}')::numeric else price_max_aed end,
          duration_min = case when g.edits ? 'duration_min' then (g.edits -> 'duration_min' -> 'old' #>> '{}')::integer else duration_min end,
          status = 'pending', updated_at = now()
        where place_id = g.place_id and catalogue_item_id = g.catalogue_item_id;
      if v_row.target = 'place_activity' then
        select r.decided_at, r.decided_by into v_rem_at, v_rem_by from bestie.catalogue_reviews r
          where r.target in ('place', 'place_activity') and r.place_id = g.place_id
            and r.decision <> 'undone' and not (r.id = any (v_ids))
            and not exists (select 1 from bestie.catalogue_reviews u where u.undoes = r.id)
          order by r.id desc limit 1;
        update bestie.places set reviewed_at = v_rem_at, reviewed_by = v_rem_by, updated_at = now() where id = g.place_id;
      end if;
    elsif g.target = 'event' then
      update bestie.catalogue_items set
          title = case when g.edits ? 'title' then g.edits -> 'title' ->> 'old' else title end,
          time_note = case when g.edits ? 'time_note' then g.edits -> 'time_note' ->> 'old' else time_note end,
          ends_on = case when g.edits ? 'ends_on' then (g.edits -> 'ends_on' -> 'old' #>> '{}')::date else ends_on end,
          status = 'pending', updated_at = now()
        where id = g.catalogue_item_id;
    else
      update bestie.content_items set screen = 'held', updated_at = now() where id = g.content_item_id;
    end if;

    insert into bestie.catalogue_reviews (target, place_id, catalogue_item_id, content_item_id, decision, undoes, run_id, decided_by)
      values (g.target, g.place_id, g.catalogue_item_id, g.content_item_id, 'undone', g.id, g.run_id, p_actor);
  end loop;
  return 'undone';
end $$;

-- Locked: service_role only.
revoke execute on function
  bestie.reserve_google_calls(text, integer, integer),
  bestie.undo_catalogue_decision(uuid, text, uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  bestie.reserve_google_calls(text, integer, integer),
  bestie.undo_catalogue_decision(uuid, text, uuid, uuid, uuid)
  to service_role;
