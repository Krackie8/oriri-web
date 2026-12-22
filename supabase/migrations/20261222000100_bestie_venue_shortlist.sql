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
