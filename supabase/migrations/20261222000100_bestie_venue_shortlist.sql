-- Neutral venue shortlist (spec 2026-12-22), step 1: the schema. Price freshness on a venue's activity, the cost and
-- time snapshot on a Suggestion, venue taps, and where she went. Additive; sweep_refresh_place is recreated in full
-- with one added update (price_checked_at for every price the venue's site confirmed, changed or not).

set local lock_timeout = '5s';

-- ===== 1. Price freshness =====
-- A venue's price older than 60 days stops feeding cards. Backfill: place_activities has no created_at, so the row's
-- updated_at (its last price write) stands in for rows that have a price.
alter table bestie.place_activities add column price_checked_at timestamptz;
update bestie.place_activities set price_checked_at = updated_at where price_max_aed is not null;

-- ===== 2. The Suggestion snapshot =====
-- Null means not a place activity, or a Suggestion made before this. places_shown (20261122000200) already exists.
alter table bestie.suggestions
  add column cost_aed numeric(8,2),
  add column activity_min integer,
  add column travel_min integer,
  add column place_scope text constraint suggestions_place_scope_known check (place_scope in ('nearby', 'none'));

-- ===== 3. Where she went (optional, one tap, earns nothing) =====
alter table bestie.completions
  add column went_place_id uuid references bestie.places(id) on delete set null,
  add column went_elsewhere boolean not null default false,
  add constraint completions_went_one_answer check (not (went_elsewhere and went_place_id is not null));

-- ===== 4. Venue taps =====
-- A tap on a venue row (place_id) or on "Search near you" (place_id null). member_id is nulled on account deletion,
-- like the Suggestion it belongs to.
create table bestie.place_taps (
  id uuid primary key default gen_random_uuid(),
  suggestion_id uuid not null references bestie.suggestions(id) on delete cascade,
  member_id uuid references bestie.members(id) on delete set null,
  place_id uuid references bestie.places(id) on delete set null,
  tapped_at timestamptz not null default now()
);
create index place_taps_suggestion_idx on bestie.place_taps (suggestion_id);

-- Locked: service_role only, RLS on and forced, no policy for authenticated.
revoke all on bestie.place_taps from public, anon, authenticated;
grant all on bestie.place_taps to service_role;
alter table bestie.place_taps enable row level security;
alter table bestie.place_taps force row level security;

-- ===== 5. sweep_refresh_place, recreated with price_checked_at =====
-- One refresh of an approved place, in one call. Google gives only closed (businessStatus): its lat, lng and
-- openingHours in p are ignored. Hours come from siteHours, the venue's own site, read by the task. Answers
-- { changed, closed }, or { refused: runNotOpen | notApproved }, never an error.
-- p = { runId, placeId (bestie.places.id), siteHours, closed, prices: [{ slug, priceMinAed, priceMaxAed, durationMin }] }.
-- Only an approved place changes, and only its approved activities' prices (never a new activity; an unknown slug is
-- skipped). Hours, status and prices are applied and logged in catalogue_changes, one row per changed field. fetched_at
-- is updated and not logged. last_run_id is set only when something was logged. A refresh is never a find.
-- Lock order as everywhere here: the run (for no key update), then the place, then its activities.
create or replace function bestie.sweep_refresh_place(p jsonb) returns jsonb
  language plpgsql security invoker set search_path = '' as $$
declare
  v_run uuid := (p ->> 'runId')::uuid;
  v_status text;
  v_place bestie.places;
  v_hours jsonb := nullif(p -> 'siteHours', 'null'::jsonb); -- no hours from the site keeps the hours we have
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
      update bestie.place_activities set price_min_aed = v_min, price_max_aed = v_max, duration_min = v_dur, updated_at = now(),
          price_checked_at = now()
        where place_id = v_act.place_id and catalogue_item_id = v_act.catalogue_item_id;
    else
      -- The venue's site confirmed this price and it did not change: still checked today.
      update bestie.place_activities set price_checked_at = now()
        where place_id = v_act.place_id and catalogue_item_id = v_act.catalogue_item_id;
    end if;
  end loop;

  update bestie.places set
      fetched_at = now(), opening_hours = coalesce(v_hours, opening_hours), status = coalesce(v_new_status, status),
      last_run_id = case when v_changed > 0 then v_run else last_run_id end, updated_at = now()
    where id = v_place.id;
  return jsonb_build_object('changed', v_changed, 'closed', v_closed);
end $$;

-- Locked: service_role only (create or replace keeps the grants; stated again for the record).
revoke execute on function bestie.sweep_refresh_place(jsonb) from public, anon, authenticated;
grant execute on function bestie.sweep_refresh_place(jsonb) to service_role;


-- ===== 6. Where a price is written from the venue's own site or checked by a person, it is checked now =====
-- sweep_add_place (a find's prices come from the venue's site), decide_place and decide_place_activity (Ren checks the
-- price when approving, with or without edits). All recreated in full from their latest definitions, each with the
-- price_checked_at additions only. Undo paths are left alone: they restore old prices and do not make them fresh.
-- A rejection does not touch price_checked_at.

create or replace function bestie.sweep_add_place(p jsonb) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  v_run uuid := (p ->> 'runId')::uuid;
  v_source text := coalesce(nullif(p ->> 'source', ''), 'google');
  v_source_id text := coalesce(nullif(p ->> 'sourceId', ''), p ->> 'placeId');
  v_intake_id uuid := nullif(p ->> 'intakeId', '')::uuid;
  v_want_trusted boolean := coalesce((p ->> 'trusted')::boolean, false);
  v_hours jsonb := nullif(p -> 'openingHours', 'null'::jsonb);
  v_status text;
  v_finds int;
  v_trusted_n int;
  v_pending_n int;
  v_lat numeric;
  v_lng numeric;
  v_ov text;
  v_intake_host text;
  v_intake_route text;
  v_area text := p ->> 'area';
  v_hosts text[];
  v_id uuid;
  v_place bestie.places;
  v_reason text;
  v_lane text; -- trusted or pending, for a brand-new place
  v_whole boolean := false; -- the whole place goes to Ren: it is new, or it comes back
  v_n int;
  v_answer text;
begin
  if v_source not in ('google', 'overture', 'manual') then
    raise exception 'source must be google, overture or manual' using errcode = '22023';
  end if;
  select status into v_status from bestie.catalogue_runs where id = v_run for no key update;
  if not found or v_status <> 'running' then return 'runNotOpen'; end if;

  if v_intake_id is not null then
    select q.lat, q.lng, q.overture_id, bestie.host_of(q.website), q.route, coalesce(q.area, p ->> 'area')
      into v_lat, v_lng, v_ov, v_intake_host, v_intake_route, v_area
      from bestie.catalogue_intake q where q.id = v_intake_id;
    if not found then v_area := p ->> 'area'; end if;
    if v_lat is null or v_lng is null then v_lat := null; v_lng := null; end if;
    -- Member suggestions never take the trusted lane, whatever the request says.
    if v_intake_route = 'member' then v_want_trusted := false; end if;
  end if;
  v_hosts := array[bestie.host_of(p ->> 'website'), v_intake_host];

  <<find>>
  begin
    v_finds := bestie.sweep_run_finds(v_run);
    if v_finds >= 30 then v_answer := 'capped'; exit find; end if;
    v_trusted_n := bestie.sweep_run_trusted(v_run);
    v_pending_n := v_finds - v_trusted_n;
    -- Only an activity that needs a place may be found at one (walk, podcast or fridge never can).
    if exists (select 1 from jsonb_array_elements(p -> 'activities') a
               where not exists (select 1 from bestie.catalogue_items ci where ci.slug = a ->> 'slug' and ci.needs_place)) then
      v_answer := 'unknownActivity'; exit find;
    end if;

    -- The same place: this source and id first, then the overture_id, then the website host with the same
    -- normalised name (R11: a host alone may be a chain's; and when both sides have an Overture id, only ids count).
    select * into v_place from bestie.places pl
      where (pl.source = v_source and pl.source_id = v_source_id)
         or (v_ov is not null and pl.overture_id = v_ov)
         or (bestie.host_of(pl.website) = any(v_hosts) and not (v_ov is not null and pl.overture_id is not null)
             and bestie.normalise_name(pl.name) = bestie.normalise_name(p ->> 'name'))
      order by case when pl.source = v_source and pl.source_id = v_source_id then 0 when pl.overture_id = v_ov then 1 else 2 end,
        pl.created_at, pl.id
      limit 1 for update;

    if v_place.id is null then
      v_lane := case when v_want_trusted and v_trusted_n < 20 then 'trusted' else 'pending' end;
      if v_lane = 'pending' and v_pending_n >= 10 then v_answer := 'capped'; exit find; end if;
      insert into bestie.places (source, source_id, name, lat, lng, area, website, source_url, opening_hours, status,
          approved_at, approved_by, fetched_at, run_id, last_run_id, overture_id)
        values (v_source, v_source_id, p ->> 'name', v_lat, v_lng, v_area, p ->> 'website', p ->> 'sourceUrl', v_hours,
          case when v_lane = 'trusted' then 'approved' else 'pending' end,
          case when v_lane = 'trusted' then now() end, null, now(), v_run, v_run, v_ov)
        on conflict do nothing
        returning id into v_id;
      if v_id is null then
        -- Another call stored it in the meantime: it is a place we have.
        select * into v_place from bestie.places pl
          where (pl.source = v_source and pl.source_id = v_source_id) or (v_ov is not null and pl.overture_id = v_ov)
          order by case when pl.source = v_source and pl.source_id = v_source_id then 0 else 1 end, pl.created_at, pl.id
          limit 1 for update;
        if v_place.id is null then raise exception 'sweep_add_place: the place could not be stored or found'; end if;
      else
        v_whole := true;
      end if;
    end if;

    if not v_whole then
      v_id := v_place.id;
      if v_place.status = 'rejected' then
        -- DEC-023 section 8: it stays rejected, unless the run was bad or it was closed and is now found again.
        -- It comes back pending, never by the trusted lane.
        select reason into v_reason from bestie.catalogue_reviews
          where target = 'place' and place_id = v_id order by decided_at desc, id desc limit 1;
        if v_reason is null or v_reason not in ('bad_run', 'closed') then v_answer := 'known'; exit find; end if;
        if v_pending_n >= 10 then v_answer := 'capped'; exit find; end if;
        update bestie.places set status = 'pending', run_id = v_run, last_run_id = v_run, fetched_at = now(),
            name = p ->> 'name', area = v_area, website = p ->> 'website', source_url = p ->> 'sourceUrl',
            opening_hours = v_hours,
            lat = case when v_lat is not null then v_lat else lat end, lng = case when v_lat is not null then v_lng else lng end,
            overture_id = case when overture_id is null and v_ov is not null
                                 and not exists (select 1 from bestie.places o where o.overture_id = v_ov) then v_ov else overture_id end,
            reviewed_at = null, reviewed_by = null, updated_at = now()
          where id = v_id;
        v_whole := true;
        v_lane := 'pending';
      elsif v_place.status not in ('approved', 'pending') then
        -- Closed (or any other state Ren doesn't review activities in): nothing is added, and it never counts.
        v_answer := 'known'; exit find;
      elsif v_place.status = 'pending' and (v_place.lat is null or v_place.lng is null) and v_lat is not null then
        -- A pending place with no position takes the intake row's (Overture's), so Ren can still approve it.
        -- Not a find: the place keeps its own run, so the count is unchanged.
        update bestie.places set lat = v_lat, lng = v_lng, fetched_at = now(), updated_at = now(),
            overture_id = case when overture_id is null and v_ov is not null
                                 and not exists (select 1 from bestie.places o where o.overture_id = v_ov) then v_ov else overture_id end
          where id = v_id;
      end if;
    end if;

    if v_whole then
      -- A returning place's rejected activities come back as pending; its approved or pending ones stay as they are.
      -- A trusted place's activities are approved with it.
      insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, evidence_url, status, run_id, price_checked_at)
        select v_id, ci.id, (a ->> 'priceMinAed')::numeric, (a ->> 'priceMaxAed')::numeric, (a ->> 'durationMin')::integer,
          a ->> 'priceSource', case when v_lane = 'trusted' then 'approved' else 'pending' end, v_run, now()
        from jsonb_array_elements(p -> 'activities') a join bestie.catalogue_items ci on ci.slug = a ->> 'slug' and ci.needs_place
        on conflict (place_id, catalogue_item_id) do update
          set price_min_aed = excluded.price_min_aed, price_max_aed = excluded.price_max_aed, duration_min = excluded.duration_min,
            evidence_url = excluded.evidence_url, status = 'pending', run_id = v_run, updated_at = now(), price_checked_at = now()
          where bestie.place_activities.status = 'rejected';
      insert into bestie.place_signals (place_id, kind, text, evidence_url, run_id)
        select v_id, s ->> 'kind', s ->> 'text', s ->> 'evidenceUrl', v_run
        from jsonb_array_elements(coalesce(p -> 'signals', '[]'::jsonb)) s
        where not exists (select 1 from bestie.place_signals o where o.place_id = v_id and o.kind = s ->> 'kind' and o.text = s ->> 'text');
      if v_lane = 'trusted' then
        insert into bestie.catalogue_reviews (target, place_id, decision, note, run_id, decided_by)
          values ('place', v_id, 'approved', 'trusted lane', v_run, null);
        v_answer := 'trusted';
      else
        v_answer := 'added';
      end if;
      exit find;
    end if;

    -- A place we have (approved or pending): only the activities it doesn't have yet, as pending. That is a pending
    -- find unless this run already counts the place.
    if v_pending_n >= 10
       and exists (select 1 from jsonb_array_elements(p -> 'activities') a join bestie.catalogue_items ci on ci.slug = a ->> 'slug'
                   where not exists (select 1 from bestie.place_activities pa where pa.place_id = v_id and pa.catalogue_item_id = ci.id))
       and v_place.run_id is distinct from v_run
       and not exists (select 1 from bestie.place_activities pa where pa.place_id = v_id and pa.run_id = v_run) then
      v_answer := 'capped'; exit find;
    end if;
    insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, evidence_url, status, run_id, price_checked_at)
      select v_id, ci.id, (a ->> 'priceMinAed')::numeric, (a ->> 'priceMaxAed')::numeric, (a ->> 'durationMin')::integer,
        a ->> 'priceSource', 'pending', v_run, now()
      from jsonb_array_elements(p -> 'activities') a join bestie.catalogue_items ci on ci.slug = a ->> 'slug' and ci.needs_place
      on conflict (place_id, catalogue_item_id) do nothing;
    get diagnostics v_n = row_count;
    if v_n > 0 then
      -- Bookkeeping only, so an approved place (whose every change is logged) is left alone.
      update bestie.places set last_run_id = v_run where id = v_id and status = 'pending';
      v_answer := 'added';
    else
      v_answer := 'known';
    end if;
  end find;

  -- Last, after the place and its activities: the intake row, by primary key.
  if v_intake_id is not null then
    if v_answer = 'capped' then
      update bestie.catalogue_intake set state = 'queued', taken_by_run = null, outcome = 'capped', updated_at = now()
        where id = v_intake_id and state = 'taken';
    else
      perform bestie.intake_outcome(v_intake_id, v_answer);
      if v_id is not null then
        update bestie.catalogue_intake set place_id = v_id where id = v_intake_id;
      end if;
    end if;
  end if;
  return v_answer;
end $$;

create or replace function bestie.decide_place(p_actor uuid, p_place uuid, p_decision text, p_reason text, p_note text,
                                    p_activities jsonb, p_edits jsonb) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  v_place bestie.places;
  v_pending int;
  v_listed int;
  v_matched int;
  v_unclear int;
  v_edits jsonb := '{}';
  v_signals_old jsonb;
  v_signals_new jsonb;
  v_act record;
  v_act_edits jsonb;
begin
  if p_decision not in ('approved', 'edited_approved', 'rejected') then
    raise exception 'decide_place: unknown decision %', p_decision;
  end if;
  if p_reason = 'bad_run' then
    raise exception 'decide_place: bad_run is written only by undo_catalogue_run';
  end if;
  select * into v_place from bestie.places where id = p_place for update;
  if not found then return 'notFound'; end if;
  if v_place.status <> 'pending' then return 'notPending'; end if;

  if p_decision = 'rejected' then
    update bestie.places set status = 'rejected', reviewed_at = now(), reviewed_by = p_actor, updated_at = now()
      where id = p_place;
    insert into bestie.catalogue_reviews (target, place_id, decision, reason, note, run_id, decided_by)
      values ('place', p_place, 'rejected', p_reason, p_note, v_place.run_id, p_actor);
    with r as (
      update bestie.place_activities set status = 'rejected', updated_at = now()
        where place_id = p_place and status = 'pending'
        returning catalogue_item_id, run_id)
    insert into bestie.catalogue_reviews (target, place_id, catalogue_item_id, decision, reason, run_id, decided_by)
      select 'place_activity', p_place, catalogue_item_id, 'rejected', p_reason, run_id, p_actor from r;
    return 'decided';
  end if;

  select count(*) into v_pending
    from (select 1 from bestie.place_activities where place_id = p_place and status = 'pending' for update) s;
  -- An entry without a boolean approve fails toward safety: the whole list is refused.
  select count(*), count(distinct pa.catalogue_item_id), count(*) filter (where jsonb_typeof(e -> 'approve') is distinct from 'boolean')
    into v_listed, v_matched, v_unclear
    from jsonb_array_elements(coalesce(p_activities, '[]')) e
    left join bestie.place_activities pa on pa.place_id = p_place and pa.status = 'pending'
      and pa.catalogue_item_id = (e ->> 'catalogue_item_id')::uuid;
  if v_listed <> v_pending or v_matched <> v_pending or v_unclear > 0 then return 'activitiesMismatch'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(p_activities, '[]')) e where e -> 'approve' = 'true') then
    return 'needsActivity';
  end if;
  if v_place.lat is null or v_place.lng is null then return 'noPosition'; end if;

  -- A plain approve that carries edits is an edit: they are applied and logged, never dropped.
  if p_decision = 'approved' and (coalesce(p_edits, '{}') not in ('{}', 'null')
      or exists (select 1 from jsonb_array_elements(p_activities) e
                 where e -> 'approve' = 'true' and (e ?| array['price_min_aed', 'price_max_aed', 'duration_min']))) then
    p_decision := 'edited_approved';
  end if;
  if p_decision = 'edited_approved' then
    v_edits := bestie.catalogue_edits(to_jsonb(v_place), p_edits, '{name,area}');
    select jsonb_agg(jsonb_build_object('id', s.id, 'text', s.text) order by s.id),
           jsonb_agg(jsonb_build_object('id', s.id, 'text', e ->> 'text') order by s.id)
      into v_signals_old, v_signals_new
      from jsonb_array_elements(coalesce(p_edits -> 'signals', '[]')) e
      join bestie.place_signals s on s.id = (e ->> 'id')::uuid and s.place_id = p_place
      where s.text is distinct from e ->> 'text';
    if v_signals_old is not null then
      update bestie.place_signals s set text = e ->> 'text'
        from jsonb_array_elements(p_edits -> 'signals') e
        where s.id = (e ->> 'id')::uuid and s.place_id = p_place;
      v_edits := v_edits || jsonb_build_object('signals', jsonb_build_object('old', v_signals_old, 'new', v_signals_new));
    end if;
  end if;

  update bestie.places set
      name = case when v_edits ? 'name' then v_edits -> 'name' ->> 'new' else name end,
      area = case when v_edits ? 'area' then v_edits -> 'area' ->> 'new' else area end,
      status = 'approved', approved_at = now(), approved_by = p_actor,
      reviewed_at = now(), reviewed_by = p_actor, updated_at = now()
    where id = p_place;
  insert into bestie.catalogue_reviews (target, place_id, decision, note, edits, run_id, decided_by)
    values ('place', p_place, case when v_edits = '{}' then 'approved' else 'edited_approved' end,
            p_note, nullif(v_edits, '{}'), v_place.run_id, p_actor);

  for v_act in
    select pa.*, e as item
      from jsonb_array_elements(p_activities) e
      join bestie.place_activities pa on pa.place_id = p_place and pa.catalogue_item_id = (e ->> 'catalogue_item_id')::uuid
  loop
    if v_act.item -> 'approve' <> 'true' then
      update bestie.place_activities set status = 'rejected', updated_at = now()
        where place_id = p_place and catalogue_item_id = v_act.catalogue_item_id;
      insert into bestie.catalogue_reviews (target, place_id, catalogue_item_id, decision, reason, run_id, decided_by)
        values ('place_activity', p_place, v_act.catalogue_item_id, 'rejected', 'not_a_fit', v_act.run_id, p_actor);
    else
      v_act_edits := case when p_decision = 'edited_approved'
        then bestie.catalogue_edits(to_jsonb(v_act), v_act.item, '{price_min_aed,price_max_aed,duration_min}') else '{}' end;
      update bestie.place_activities set
          price_min_aed = case when v_act_edits ? 'price_min_aed' then (v_act_edits -> 'price_min_aed' ->> 'new')::numeric else price_min_aed end,
          price_max_aed = case when v_act_edits ? 'price_max_aed' then (v_act_edits -> 'price_max_aed' ->> 'new')::numeric else price_max_aed end,
          duration_min = case when v_act_edits ? 'duration_min' then (v_act_edits -> 'duration_min' ->> 'new')::integer else duration_min end,
          status = 'approved', updated_at = now(), price_checked_at = now()
        where place_id = p_place and catalogue_item_id = v_act.catalogue_item_id;
      insert into bestie.catalogue_reviews (target, place_id, catalogue_item_id, decision, edits, run_id, decided_by)
        values ('place_activity', p_place, v_act.catalogue_item_id,
                case when v_act_edits = '{}' then 'approved' else 'edited_approved' end,
                nullif(v_act_edits, '{}'), v_act.run_id, p_actor);
    end if;
  end loop;
  return 'decided';
end $$;

create or replace function bestie.decide_place_activity(p_actor uuid, p_place uuid, p_item uuid, p_decision text, p_reason text,
                                             p_note text, p_edits jsonb) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  v_place_status text;
  v_act bestie.place_activities;
  v_edits jsonb := '{}';
begin
  if p_decision not in ('approved', 'edited_approved', 'rejected') then
    raise exception 'decide_place_activity: unknown decision %', p_decision;
  end if;
  if p_reason = 'bad_run' then
    raise exception 'decide_place_activity: bad_run is written only by undo_catalogue_run';
  end if;
  -- The place is locked before its activity, the same order as decide_place, so the two never deadlock.
  select status into v_place_status from bestie.places where id = p_place for update;
  select * into v_act from bestie.place_activities where place_id = p_place and catalogue_item_id = p_item for update;
  if not found then return 'notFound'; end if;
  if v_act.status <> 'pending' then return 'notPending'; end if;
  if v_place_status <> 'approved' then return 'placeNotApproved'; end if;

  -- A plain approve that carries edits is an edit: they are applied and logged, never dropped.
  if p_decision = 'approved' and coalesce(p_edits, '{}') not in ('{}', 'null') then p_decision := 'edited_approved'; end if;
  if p_decision = 'edited_approved' then
    v_edits := bestie.catalogue_edits(to_jsonb(v_act), p_edits, '{price_min_aed,price_max_aed,duration_min}');
  end if;
  update bestie.place_activities set
      price_min_aed = case when v_edits ? 'price_min_aed' then (v_edits -> 'price_min_aed' ->> 'new')::numeric else price_min_aed end,
      price_max_aed = case when v_edits ? 'price_max_aed' then (v_edits -> 'price_max_aed' ->> 'new')::numeric else price_max_aed end,
      duration_min = case when v_edits ? 'duration_min' then (v_edits -> 'duration_min' ->> 'new')::integer else duration_min end,
      status = case when p_decision = 'rejected' then 'rejected' else 'approved' end,
      updated_at = now(),
      price_checked_at = case when p_decision = 'rejected' then price_checked_at else now() end
    where place_id = p_place and catalogue_item_id = p_item;
  update bestie.places set reviewed_at = now(), reviewed_by = p_actor where id = p_place;
  insert into bestie.catalogue_reviews (target, place_id, catalogue_item_id, decision, reason, note, edits, run_id, decided_by)
    values ('place_activity', p_place, p_item,
            case when p_decision = 'rejected' then 'rejected' when v_edits = '{}' then 'approved' else 'edited_approved' end,
            case when p_decision = 'rejected' then p_reason end, p_note, nullif(v_edits, '{}'), v_act.run_id, p_actor);
  return 'decided';
end $$;

revoke execute on function bestie.sweep_add_place(jsonb), bestie.decide_place(uuid, uuid, text, text, text, jsonb, jsonb),
  bestie.decide_place_activity(uuid, uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function bestie.sweep_add_place(jsonb), bestie.decide_place(uuid, uuid, text, text, text, jsonb, jsonb),
  bestie.decide_place_activity(uuid, uuid, uuid, text, text, text, jsonb) to service_role;
