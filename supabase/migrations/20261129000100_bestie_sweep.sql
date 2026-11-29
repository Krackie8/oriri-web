-- Saturday sweep (spec 2026-11-28), step 2: the migration. Additive, except undo_catalogue_run, which is
-- replaced with the same signature and behaviour plus the content step. The pg_cron schedule is not here:
-- the release step runs select cron.schedule('bestie-sweep-daily', '0 23 * * *', 'select bestie.sweep_daily()').

set local lock_timeout = '5s';

-- ===== 1. Places without coordinates may be approved =====
-- Google's terms limit how long coordinates are kept, so the sweep clears them and leaves the status alone.
alter table bestie.places drop constraint places_approved_has_coords;

-- ===== 2. The Google count gains two kinds =====
alter table bestie.google_usage drop constraint google_usage_kind_check;
alter table bestie.google_usage
  add constraint google_usage_kind_check check (kind in ('details', 'photo', 'map', 'search', 'refresh'));

-- ===== 3. What a run read and how each source went =====
alter table bestie.catalogue_runs
  add column sources jsonb,
  add column reads integer;
alter table bestie.content_items add column run_id uuid references bestie.catalogue_runs(id);
create index content_items_run_idx on bestie.content_items (run_id);

-- ===== 4. Undo also holds the run's content =====
-- Undo a finished run (the sweep adds a step: the content it let through goes back to held): reject its pending finds as bad_run, then put back each change it applied,
-- newest first, but only where the field still holds what the run wrote. Fields changed since are listed in skipped.
create or replace function bestie.undo_catalogue_run(p_actor uuid, p_run uuid) returns jsonb
  language plpgsql security invoker set search_path = '' as $$
declare
  v_status text;
  v_n int;
  v_rejected int := 0;
  v_restored int := 0;
  v_held int := 0;
  v_skipped jsonb := '[]';
  v_paired bigint[] := '{}';
  v_ok boolean;
  c bestie.catalogue_changes;
  v_pair bestie.catalogue_changes;
  v_min bestie.catalogue_changes;
  v_max bestie.catalogue_changes;
begin
  -- for no key update: it serializes undo against undo but not against the key-share lock every
  -- insert or update referencing this run takes (review rows, places), so a decision holding a place
  -- never waits on the run while undo waits on that place.
  select status into v_status from bestie.catalogue_runs where id = p_run for no key update;
  if not found or v_status in ('undone', 'running') then
    return jsonb_build_object(
      'result', case when v_status = 'undone' then 'alreadyUndone' when v_status = 'running' then 'stillRunning' else 'notFound' end,
      'rejected', 0, 'restored', 0, 'skipped', '[]'::jsonb, 'held', 0);
  end if;

  -- Lock order, the same in every function here: place before its activities (the run row, held
  -- no key update, blocks only another undo). So after the run, lock
  -- every place this undo will touch, in id order: its pending places, the places of its pending
  -- activities, and the places its changes name. Only then are activities and events updated.
  perform 1 from bestie.places
    where id in (select id from bestie.places where run_id = p_run and status = 'pending'
                 union select place_id from bestie.place_activities where run_id = p_run and status = 'pending'
                 union select place_id from bestie.catalogue_changes where run_id = p_run)
    order by id for update;

  with r as (
    update bestie.places set status = 'rejected', reviewed_at = now(), reviewed_by = p_actor, updated_at = now()
      where run_id = p_run and status = 'pending' returning id)
  insert into bestie.catalogue_reviews (target, place_id, decision, reason, run_id, decided_by)
    select 'place', id, 'rejected', 'bad_run', p_run, p_actor from r;
  get diagnostics v_n = row_count;
  v_rejected := v_rejected + v_n;

  with r as (
    update bestie.place_activities set status = 'rejected', updated_at = now()
      where run_id = p_run and status = 'pending' returning place_id, catalogue_item_id)
  insert into bestie.catalogue_reviews (target, place_id, catalogue_item_id, decision, reason, run_id, decided_by)
    select 'place_activity', place_id, catalogue_item_id, 'rejected', 'bad_run', p_run, p_actor from r;
  get diagnostics v_n = row_count;
  v_rejected := v_rejected + v_n;

  with r as (
    update bestie.catalogue_items set status = 'rejected', updated_at = now()
      where run_id = p_run and status = 'pending' returning id)
  insert into bestie.catalogue_reviews (target, catalogue_item_id, decision, reason, run_id, decided_by)
    select 'event', id, 'rejected', 'bad_run', p_run, p_actor from r;
  get diagnostics v_n = row_count;
  v_rejected := v_rejected + v_n;

  -- One case on field, no dynamic SQL. Each restore matches only while the field still equals
  -- the run's new_value (compared as jsonb); otherwise nothing is found and the change is skipped.
  -- The two price bounds of one (place, item) changed by this run go back as a pair: both only when
  -- both still hold what the run wrote, else both are skipped. Each restore runs in its own block, so
  -- one that would break a check (a price bound that would cross the other) is skipped and the rest
  -- go ahead. These blocks take no new locks out of order: every place is already locked above.
  for c in select * from bestie.catalogue_changes where run_id = p_run order by id desc loop
    continue when c.id = any(v_paired);
    v_pair := null;
    if c.field in ('price_min_aed', 'price_max_aed') then
      select * into v_pair from bestie.catalogue_changes
        where run_id = p_run and place_id = c.place_id and catalogue_item_id = c.catalogue_item_id
          and field = case c.field when 'price_min_aed' then 'price_max_aed' else 'price_min_aed' end
          and not (id = any(v_paired))
        order by id desc limit 1;
    end if;
    begin
      if v_pair.id is not null then
        v_paired := v_paired || v_pair.id;
        v_min := case when c.field = 'price_min_aed' then c else v_pair end;
        v_max := case when c.field = 'price_max_aed' then c else v_pair end;
        update bestie.place_activities set price_min_aed = (v_min.old_value #>> '{}')::numeric,
            price_max_aed = (v_max.old_value #>> '{}')::numeric, updated_at = now()
          where place_id = c.place_id and catalogue_item_id = c.catalogue_item_id
            and coalesce(to_jsonb(price_min_aed), 'null') = coalesce(v_min.new_value, 'null')
            and coalesce(to_jsonb(price_max_aed), 'null') = coalesce(v_max.new_value, 'null');
      else
        case c.field
          when 'name' then
            update bestie.places set name = c.old_value #>> '{}', updated_at = now()
              where id = c.place_id and coalesce(to_jsonb(name), 'null') = coalesce(c.new_value, 'null');
          when 'area' then
            update bestie.places set area = c.old_value #>> '{}', updated_at = now()
              where id = c.place_id and coalesce(to_jsonb(area), 'null') = coalesce(c.new_value, 'null');
          when 'website' then
            update bestie.places set website = c.old_value #>> '{}', updated_at = now()
              where id = c.place_id and coalesce(to_jsonb(website), 'null') = coalesce(c.new_value, 'null');
          when 'opening_hours' then
            update bestie.places set opening_hours = nullif(c.old_value, 'null'), updated_at = now()
              where id = c.place_id and coalesce(opening_hours, 'null') = coalesce(c.new_value, 'null');
          when 'status' then
            update bestie.places set status = c.old_value #>> '{}', updated_at = now()
              where id = c.place_id and coalesce(to_jsonb(status), 'null') = coalesce(c.new_value, 'null');
          when 'price_min_aed' then
            update bestie.place_activities set price_min_aed = (c.old_value #>> '{}')::numeric, updated_at = now()
              where place_id = c.place_id and catalogue_item_id = c.catalogue_item_id
                and coalesce(to_jsonb(price_min_aed), 'null') = coalesce(c.new_value, 'null');
          when 'price_max_aed' then
            update bestie.place_activities set price_max_aed = (c.old_value #>> '{}')::numeric, updated_at = now()
              where place_id = c.place_id and catalogue_item_id = c.catalogue_item_id
                and coalesce(to_jsonb(price_max_aed), 'null') = coalesce(c.new_value, 'null');
          when 'duration_min' then
            update bestie.place_activities set duration_min = (c.old_value #>> '{}')::integer, updated_at = now()
              where place_id = c.place_id and catalogue_item_id = c.catalogue_item_id
                and coalesce(to_jsonb(duration_min), 'null') = coalesce(c.new_value, 'null');
        end case;
      end if;
      v_ok := found;
    exception when check_violation or not_null_violation then
      v_ok := false;
    end;
    if v_ok then
      v_restored := v_restored + case when v_pair.id is not null then 2 else 1 end;
    else
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('change_id', c.id, 'field', c.field));
      if v_pair.id is not null then
        v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('change_id', v_pair.id, 'field', v_pair.field));
      end if;
    end if;
  end loop;

  -- Content the run itself let through goes back to held. No review row: nobody decided it. Content a person
  -- released or removed by hand has a review row and stays as they left it.
  update bestie.content_items set screen = 'held', updated_at = now()
    where run_id = p_run and screen = 'passed'
      and not exists (select 1 from bestie.catalogue_reviews r where r.target = 'content' and r.content_item_id = content_items.id);
  get diagnostics v_held = row_count;

  update bestie.catalogue_runs set status = 'undone', undone_at = now(), undone_by = p_actor where id = p_run;
  return jsonb_build_object('result', 'undone', 'rejected', v_rejected, 'restored', v_restored, 'skipped', v_skipped, 'held', v_held);
end $$;

-- ===== 5. The daily sweep =====
create function bestie.sweep_daily() returns jsonb
  language plpgsql security invoker set search_path = '' as $$
declare
  v_cleared int;
  v_closed int;
begin
  update bestie.places set lat = null, lng = null, updated_at = now()
    where source = 'google' and fetched_at < now() - interval '30 days' and (lat is not null or lng is not null);
  get diagnostics v_cleared = row_count;

  update bestie.catalogue_runs set status = 'failed', error = 'The run didn''t finish.', finished_at = now()
    where status = 'running' and started_at < now() - interval '6 hours';
  get diagnostics v_closed = row_count;

  return jsonb_build_object('cleared', v_cleared, 'closedRuns', v_closed);
end $$;

-- Locked: service_role only.
revoke execute on function bestie.undo_catalogue_run(uuid, uuid), bestie.sweep_daily() from public, anon, authenticated;
grant execute on function bestie.undo_catalogue_run(uuid, uuid), bestie.sweep_daily() to service_role;

-- ===== 6. The sweep door writes finds =====
-- A run holds at most 30 finds. Counted: its places and events, plus the places of earlier runs that got a
-- new pending activity from it (one each). A find the sweep already knew never counts.
create function bestie.sweep_run_finds(p_run uuid) returns integer
  language sql stable security invoker set search_path = '' as $$
  select ((select count(*) from bestie.places where run_id = p_run)
    + (select count(*) from bestie.catalogue_items where run_id = p_run)
    + (select count(distinct pa.place_id) from bestie.place_activities pa
        join bestie.places p on p.id = pa.place_id
        where pa.run_id = p_run and p.run_id is distinct from p_run))::integer
$$;

-- One place find, in one call. Answers a word, never an error: added, known, capped, runNotOpen or
-- unknownActivity. p = { runId, placeId (Google's), name, area, website, sourceUrl, lat, lng, openingHours,
-- activities: [{ slug, priceMinAed, priceMaxAed, durationMin, priceSource }], signals: [{ kind, text, evidenceUrl }] }.
-- The run row is locked first (for no key update, like undo, so finds and undo wait on each other), then the
-- place, then its activities: the lock order every function here keeps.
create function bestie.sweep_add_place(p jsonb) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  v_run uuid := (p ->> 'runId')::uuid;
  v_status text;
  v_id uuid;
  v_place bestie.places;
  v_reason text;
  v_whole boolean := false; -- the whole place goes to Ren: it is new, or it comes back
  v_n int;
begin
  select status into v_status from bestie.catalogue_runs where id = v_run for no key update;
  if not found or v_status <> 'running' then return 'runNotOpen'; end if;
  if bestie.sweep_run_finds(v_run) >= 30 then return 'capped'; end if;
  -- Only an activity that needs a place may be found at one (walk, podcast or fridge never can).
  if exists (select 1 from jsonb_array_elements(p -> 'activities') a
             where not exists (select 1 from bestie.catalogue_items ci where ci.slug = a ->> 'slug' and ci.needs_place)) then
    return 'unknownActivity';
  end if;

  insert into bestie.places (source, source_id, name, lat, lng, area, website, source_url, opening_hours, status,
      fetched_at, run_id, last_run_id)
    values ('google', p ->> 'placeId', p ->> 'name', (p ->> 'lat')::numeric, (p ->> 'lng')::numeric, p ->> 'area',
      p ->> 'website', p ->> 'sourceUrl', nullif(p -> 'openingHours', 'null'::jsonb), 'pending', now(), v_run, v_run)
    on conflict (source, source_id) do nothing
    returning id into v_id;

  if v_id is not null then
    v_whole := true;
  else
    select * into v_place from bestie.places where source = 'google' and source_id = p ->> 'placeId' for update;
    v_id := v_place.id;
    if v_place.status = 'rejected' then
      -- DEC-023 section 8: it stays rejected, unless the run was bad or it was closed and is now found again.
      select reason into v_reason from bestie.catalogue_reviews
        where target = 'place' and place_id = v_id order by decided_at desc, id desc limit 1;
      if v_reason is null or v_reason not in ('bad_run', 'closed') then return 'known'; end if;
      update bestie.places set status = 'pending', run_id = v_run, last_run_id = v_run, fetched_at = now(),
          name = p ->> 'name', area = p ->> 'area', website = p ->> 'website', source_url = p ->> 'sourceUrl',
          opening_hours = nullif(p -> 'openingHours', 'null'::jsonb),
          lat = (p ->> 'lat')::numeric, lng = (p ->> 'lng')::numeric, reviewed_at = null, reviewed_by = null, updated_at = now()
        where id = v_id;
      v_whole := true;
    elsif v_place.status not in ('approved', 'pending') then
      -- Closed (or any other state Ren doesn't review activities in): nothing is added, and it never counts.
      return 'known';
    elsif v_place.status = 'pending' and (v_place.lat is null or v_place.lng is null) then
      -- A pending place whose position sweep_daily cleared takes the match's position back, so Ren can still approve it.
      -- Not a find: the place keeps its own run, so the count is unchanged.
      update bestie.places set lat = (p ->> 'lat')::numeric, lng = (p ->> 'lng')::numeric, fetched_at = now(), updated_at = now()
        where id = v_id;
    end if;
  end if;

  if v_whole then
    -- A returning place's rejected activities come back as pending; its approved or pending ones stay as they are.
    insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, evidence_url, status, run_id)
      select v_id, ci.id, (a ->> 'priceMinAed')::numeric, (a ->> 'priceMaxAed')::numeric, (a ->> 'durationMin')::integer,
        a ->> 'priceSource', 'pending', v_run
      from jsonb_array_elements(p -> 'activities') a join bestie.catalogue_items ci on ci.slug = a ->> 'slug' and ci.needs_place
      on conflict (place_id, catalogue_item_id) do update
        set price_min_aed = excluded.price_min_aed, price_max_aed = excluded.price_max_aed, duration_min = excluded.duration_min,
          evidence_url = excluded.evidence_url, status = 'pending', run_id = v_run, updated_at = now()
        where bestie.place_activities.status = 'rejected';
    insert into bestie.place_signals (place_id, kind, text, evidence_url, run_id)
      select v_id, s ->> 'kind', s ->> 'text', s ->> 'evidenceUrl', v_run
      from jsonb_array_elements(coalesce(p -> 'signals', '[]'::jsonb)) s
      where not exists (select 1 from bestie.place_signals o where o.place_id = v_id and o.kind = s ->> 'kind' and o.text = s ->> 'text');
    return 'added';
  end if;

  -- A place we have (approved or pending): only the activities it doesn't have yet, as pending.
  insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, evidence_url, status, run_id)
    select v_id, ci.id, (a ->> 'priceMinAed')::numeric, (a ->> 'priceMaxAed')::numeric, (a ->> 'durationMin')::integer,
      a ->> 'priceSource', 'pending', v_run
    from jsonb_array_elements(p -> 'activities') a join bestie.catalogue_items ci on ci.slug = a ->> 'slug' and ci.needs_place
    on conflict (place_id, catalogue_item_id) do nothing;
  get diagnostics v_n = row_count;
  if v_n > 0 then
    -- Bookkeeping only, so an approved place (whose every change is logged) is left alone.
    update bestie.places set last_run_id = v_run where id = v_id and status = 'pending';
    return 'added';
  end if;
  return 'known';
end $$;

-- One event find. Answers added, known (the same source link is already there), capped or runNotOpen.
-- p = { runId, title, timeNote, endsOn, sourceUrl, placeId (a place the venue matched, or null), pillars, kind,
-- energyFit, intensity, durationMin, costAed }.
create function bestie.sweep_add_event(p jsonb) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  v_run uuid := (p ->> 'runId')::uuid;
  v_status text;
begin
  select status into v_status from bestie.catalogue_runs where id = v_run for no key update;
  if not found or v_status <> 'running' then return 'runNotOpen'; end if;
  if bestie.sweep_run_finds(v_run) >= 30 then return 'capped'; end if;
  if exists (select 1 from bestie.catalogue_items where source_url = p ->> 'sourceUrl') then return 'known'; end if;

  insert into bestie.catalogue_items (title, pillars, kind, cost_aed, duration_min, energy_fit, intensity, time_note, ends_on,
      source_url, place_id, status, run_id)
    values (p ->> 'title',
      array(select x::bestie.pillar from jsonb_array_elements_text(p -> 'pillars') x),
      p ->> 'kind', (p ->> 'costAed')::numeric, (p ->> 'durationMin')::integer,
      array(select x::bestie.energy from jsonb_array_elements_text(p -> 'energyFit') x),
      (p ->> 'intensity')::smallint, nullif(p ->> 'timeNote', ''), (p ->> 'endsOn')::date, p ->> 'sourceUrl',
      (select id from bestie.places where id = nullif(p ->> 'placeId', '')::uuid), 'pending', v_run);
  return 'added';
end $$;

-- Locked: service_role only.
revoke execute on function bestie.sweep_run_finds(uuid), bestie.sweep_add_place(jsonb), bestie.sweep_add_event(jsonb)
  from public, anon, authenticated;
grant execute on function bestie.sweep_run_finds(uuid), bestie.sweep_add_place(jsonb), bestie.sweep_add_event(jsonb) to service_role;

-- ===== 7. The sweep door refreshes an approved place =====
-- One refresh, in one call: the door has read Google (position, weekly hours, whether it closed for good) and the
-- task has re-read the prices. Answers { changed, closed }, or { refused: runNotOpen | notApproved }, never an error.
-- p = { runId, placeId (bestie.places.id), lat, lng, openingHours, closed, prices: [{ slug, priceMinAed, priceMaxAed, durationMin }] }.
-- Only an approved place changes, and only its approved activities' prices (never a new activity; an unknown slug is skipped).
-- Hours, status and prices are applied and logged in catalogue_changes, one row per changed field, with the old and new value.
-- The position and fetched_at are updated and not logged: the live field check has no place for them, and the position
-- expires within 30 days anyway. last_run_id is set only when something was logged. A refresh is not a find: it never counts.
-- Lock order as everywhere here: the run (for no key update), then the place, then its activities.
create function bestie.sweep_refresh_place(p jsonb) returns jsonb
  language plpgsql security invoker set search_path = '' as $$
declare
  v_run uuid := (p ->> 'runId')::uuid;
  v_status text;
  v_place bestie.places;
  v_hours jsonb := nullif(p -> 'openingHours', 'null'::jsonb); -- no hours from Google keeps the hours we have
  v_closed boolean := coalesce((p ->> 'closed')::boolean, false);
  v_new_status text;
  v_changed int := 0;
  e jsonb;
  v_act bestie.place_activities;
  v_min numeric(8,2);
  v_max numeric(8,2);
  v_dur integer;
  v_touched boolean;
begin
  select status into v_status from bestie.catalogue_runs where id = v_run for no key update;
  if not found or v_status <> 'running' then return jsonb_build_object('refused', 'runNotOpen'); end if;
  select * into v_place from bestie.places where id = (p ->> 'placeId')::uuid for update;
  if not found or v_place.status <> 'approved' then return jsonb_build_object('refused', 'notApproved'); end if;

  if v_hours is not null and v_hours is distinct from v_place.opening_hours then
    insert into bestie.catalogue_changes (run_id, place_id, field, old_value, new_value)
      values (v_run, v_place.id, 'opening_hours', v_place.opening_hours, v_hours);
    v_changed := v_changed + 1;
  else
    v_hours := null;
  end if;

  if v_closed then
    insert into bestie.catalogue_changes (run_id, place_id, field, old_value, new_value)
      values (v_run, v_place.id, 'status', to_jsonb(v_place.status), to_jsonb('closed'::text));
    v_new_status := 'closed';
    v_changed := v_changed + 1;
  end if;

  for e in select value from jsonb_array_elements(coalesce(p -> 'prices', '[]'::jsonb)) loop
    select pa.* into v_act from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
      where pa.place_id = v_place.id and pa.status = 'approved' and ci.slug = e ->> 'slug' for update of pa;
    continue when not found;
    v_min := (e ->> 'priceMinAed')::numeric(8,2);
    v_max := (e ->> 'priceMaxAed')::numeric(8,2);
    v_dur := coalesce((e ->> 'durationMin')::integer, v_act.duration_min);
    continue when v_min is null or v_max is null or v_min < 0 or v_min > v_max or v_dur <= 0;
    v_touched := false;
    if v_min is distinct from v_act.price_min_aed then
      insert into bestie.catalogue_changes (run_id, place_id, catalogue_item_id, field, old_value, new_value)
        values (v_run, v_place.id, v_act.catalogue_item_id, 'price_min_aed', to_jsonb(v_act.price_min_aed), to_jsonb(v_min));
      v_changed := v_changed + 1; v_touched := true;
    end if;
    if v_max is distinct from v_act.price_max_aed then
      insert into bestie.catalogue_changes (run_id, place_id, catalogue_item_id, field, old_value, new_value)
        values (v_run, v_place.id, v_act.catalogue_item_id, 'price_max_aed', to_jsonb(v_act.price_max_aed), to_jsonb(v_max));
      v_changed := v_changed + 1; v_touched := true;
    end if;
    if v_dur is distinct from v_act.duration_min then
      insert into bestie.catalogue_changes (run_id, place_id, catalogue_item_id, field, old_value, new_value)
        values (v_run, v_place.id, v_act.catalogue_item_id, 'duration_min', to_jsonb(v_act.duration_min), to_jsonb(v_dur));
      v_changed := v_changed + 1; v_touched := true;
    end if;
    if v_touched then
      update bestie.place_activities set price_min_aed = v_min, price_max_aed = v_max, duration_min = v_dur, updated_at = now()
        where place_id = v_act.place_id and catalogue_item_id = v_act.catalogue_item_id;
    end if;
  end loop;

  update bestie.places set
      lat = coalesce((p ->> 'lat')::numeric, lat), lng = coalesce((p ->> 'lng')::numeric, lng),
      fetched_at = now(), opening_hours = coalesce(v_hours, opening_hours), status = coalesce(v_new_status, status),
      last_run_id = case when v_changed > 0 then v_run else last_run_id end, updated_at = now()
    where id = v_place.id;
  return jsonb_build_object('changed', v_changed, 'closed', v_closed);
end $$;

-- Locked: service_role only.
revoke execute on function bestie.sweep_refresh_place(jsonb) from public, anon, authenticated;
grant execute on function bestie.sweep_refresh_place(jsonb) to service_role;
