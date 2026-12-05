-- Growing the Catalogue (spec 2026-12-05), step 1: the schema. One intake queue every candidate venue goes through
-- (Overture, Ren's links, Member suggestions), the area centres the SQL needs to name a point's area, the per-slug
-- switches for the trusted lane, and the source columns on places. Additive. Later parts of this file add the door
-- functions and the Admin reads.

set local lock_timeout = '5s';

-- ===== 1. Places: the Overture source and its id =====
-- The inline check from 20261122000200 is named places_source_check by Postgres.
alter table bestie.places drop constraint places_source_check;
alter table bestie.places
  add constraint places_source_check check (source in ('google', 'foursquare', 'manual', 'overture'));
alter table bestie.places add column overture_id text;
alter table bestie.places add constraint places_overture_id_key unique (overture_id);

-- ===== 2. The intake queue =====
-- One row per candidate. priority: 1 Ren's link, 2 Member suggestion, 3 Overture. An Overture row is only queued with
-- everything the task needs to go and look (its id, website and position).
create table bestie.catalogue_intake (
  id uuid primary key default gen_random_uuid(),
  route text not null check (route in ('overture', 'ren', 'member')),
  priority smallint not null check (priority in (1, 2, 3)),
  name text check (char_length(name) between 1 and 200),
  website text check (website like 'https://%'),
  area text,
  lat numeric(9,6),
  lng numeric(9,6),
  overture_id text unique,
  overture_category text,
  overture_confidence numeric(4,3) check (overture_confidence between 0 and 1),
  pillar text check (pillar in ('move', 'meal', 'mindset', 'meet_up')),
  submitted_by uuid,
  note text check (char_length(note) <= 280),
  state text not null default 'queued' check (state in ('queued', 'taken', 'done', 'dropped', 'failed')),
  outcome text,
  taken_by_run uuid references bestie.catalogue_runs(id),
  tries smallint not null default 0,
  place_id uuid references bestie.places(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catalogue_intake_overture_complete check (
    route <> 'overture' or (overture_id is not null and website is not null and lat is not null and lng is not null))
);
create index catalogue_intake_queue_idx on bestie.catalogue_intake (priority, created_at) where state = 'queued';
create index catalogue_intake_run_idx on bestie.catalogue_intake (taken_by_run);
create index catalogue_intake_place_idx on bestie.catalogue_intake (place_id);

-- ===== 3. Area centres =====
-- Seeded from AREA_CENTRES in supabase/functions/server/areas.ts (one row per area). The radius is how far from its
-- centre a point still counts as that area.
create table bestie.area_centres (
  area text primary key,
  lat numeric(9,6) not null,
  lng numeric(9,6) not null,
  radius_km numeric(4,1) not null default 3 check (radius_km > 0)
);
insert into bestie.area_centres (area, lat, lng) values
  ('Al Barsha', 25.113, 55.2),
  ('Al Furjan', 25.027, 55.15),
  ('Al Quoz', 25.14, 55.23),
  ('Al Sufouh', 25.1, 55.16),
  ('Al Wasl / City Walk', 25.205, 55.26),
  ('Arabian Ranches', 25.055, 55.27),
  ('Bluewaters', 25.08, 55.12),
  ('Bur Dubai', 25.253, 55.295),
  ('Business Bay', 25.186, 55.265),
  ('DAMAC Hills', 25.025, 55.25),
  ('Deira', 25.27, 55.32),
  ('DIFC', 25.212, 55.28),
  ('Discovery Gardens', 25.04, 55.14),
  ('Downtown Dubai', 25.195, 55.275),
  ('Dubai Creek Harbour', 25.2, 55.345),
  ('Dubai Hills Estate', 25.11, 55.245),
  ('Dubai Marina', 25.08, 55.14),
  ('Dubai Silicon Oasis', 25.125, 55.385),
  ('Dubai South', 24.89, 55.16),
  ('Dubai Sports City', 25.04, 55.22),
  ('Emirates Hills', 25.07, 55.17),
  ('Jumeirah', 25.21, 55.25),
  ('Jumeirah Beach Residence (JBR)', 25.078, 55.134),
  ('Jumeirah Lake Towers (JLT)', 25.07, 55.145),
  ('Jumeirah Village Circle (JVC)', 25.06, 55.21),
  ('Jumeirah Village Triangle (JVT)', 25.045, 55.19),
  ('Karama', 25.245, 55.305),
  ('Meydan', 25.16, 55.3),
  ('Mirdif', 25.22, 55.42),
  ('Motor City', 25.045, 55.24),
  ('Palm Jumeirah', 25.115, 55.14),
  ('The Greens & The Views', 25.095, 55.175),
  ('The Springs / Meadows / Lakes', 25.065, 55.16),
  ('Town Square', 25.015, 55.29),
  ('Umm Suqeim', 25.145, 55.2);

-- The area a point is in: the nearest centre whose radius holds it (haversine, km), else 'Dubai (other)'.
create function bestie.area_for(p_lat numeric, p_lng numeric) returns text
  language sql stable security invoker set search_path = '' as $$
  select coalesce((
    select d.area from (
      select c.area,
        2 * 6371 * asin(least(1, sqrt(
          power(sin(radians((p_lat - c.lat)::float8) / 2), 2)
          + cos(radians(p_lat::float8)) * cos(radians(c.lat::float8)) * power(sin(radians((p_lng - c.lng)::float8) / 2), 2)))) as km,
        c.radius_km
      from bestie.area_centres c) d
    where d.km <= d.radius_km
    order by d.km, d.area
    limit 1), 'Dubai (other)')
$$;

-- ===== 4. Trusted slugs =====
-- Which activities may go in without Ren's one-by-one review. Meals are listed and off at launch (Khairul); turning
-- one on later is a switch.
create table bestie.trusted_slugs (
  slug text primary key references bestie.catalogue_items(slug),
  "on" boolean not null
);
insert into bestie.trusted_slugs (slug, "on") values
  ('yoga', true), ('reformer', true), ('hotclass', true), ('strength', true), ('swim', true),
  ('sauna', true), ('soundbath', true), ('massage', true), ('spaday', true),
  ('bowl', false), ('brunch', false), ('lunch', false), ('juice', false);

-- ===== 5. Locks =====
-- Locked: service_role only, RLS on and forced, no policy for authenticated.
revoke all on bestie.catalogue_intake, bestie.area_centres, bestie.trusted_slugs from public, anon, authenticated;
grant all on bestie.catalogue_intake, bestie.area_centres, bestie.trusted_slugs to service_role;
alter table bestie.catalogue_intake enable row level security;
alter table bestie.catalogue_intake force row level security;
alter table bestie.area_centres enable row level security;
alter table bestie.area_centres force row level security;
alter table bestie.trusted_slugs enable row level security;
alter table bestie.trusted_slugs force row level security;
revoke execute on function bestie.area_for(numeric, numeric) from public, anon, authenticated;
grant execute on function bestie.area_for(numeric, numeric) to service_role;

-- ===== 6. The queue functions =====
-- Filling the queue (Overture, Ren's links, Member suggestions), taking work for a run, matching Ren and Member rows
-- to Overture, dropping a row and recording its outcome. Only the admin function's service role calls them.

-- A Ren or Member row that matches an Overture row takes its overture_id, so only Overture rows need the id to be
-- unique (it is what the import upserts by). The table-level unique from section 2 becomes a partial one.
alter table bestie.catalogue_intake drop constraint catalogue_intake_overture_id_key;
create unique index catalogue_intake_overture_id_key on bestie.catalogue_intake (overture_id) where route = 'overture';

-- A site's host: lower case, without the scheme, a leading www, the port or the path. Every website comparison in
-- the queue uses it. Null when the text is not an http(s) address.
create function bestie.host_of(p_website text) returns text
  language sql immutable strict security invoker set search_path = '' as $$
  select substring(lower(p_website) from '^https?://(?:www\.)?([^/:?#]+)')
$$;

-- The SQL twin of normaliseName in supabase/functions/admin/sweepRuns.ts: lower case, anything but letters, digits
-- and white space removed, words split on white space, the word "dubai" left out, joined by one space.
create function bestie.normalise_name(p_name text) returns text
  language sql immutable strict security invoker set search_path = '' as $$
  select coalesce(string_agg(t.w, ' ' order by t.n), '')
  from regexp_split_to_table(regexp_replace(lower(p_name), '[^[:alnum:][:space:]]', '', 'g'), '[[:space:]]+')
    with ordinality as t(w, n)
  where t.w <> '' and t.w <> 'dubai'
$$;

create index catalogue_intake_host_idx on bestie.catalogue_intake (bestie.host_of(website));
create index places_host_idx on bestie.places (bestie.host_of(website));

-- The monthly Overture import. p = { places: [{ overtureId, name, website, lat, lng, category, confidence }] }, at
-- most 500. An http site is stored as https (R6). Upserts by overture_id; a row that is no longer queued is never
-- touched, and an id already on another queue row or on a place is skipped. A host alone never makes two venues one
-- (R11: a chain shares one domain across its branches), so a venue we already have is matched by host and the same
-- normalised name (R7):
--   - a queued or taken Ren or Member row with no Overture id takes Overture's id, position and category;
--   - else a place with no Overture id takes the id, and the position when it has none.
-- Anything else on that host is queued as its own row. Skipped too: anything without an id, a name, a site, a
-- position or confidence of at least 0.5.
-- Answers how many rows were inserted (a match is not an insert).
create function bestie.intake_upsert_overture(p jsonb) returns int
  language plpgsql security invoker set search_path = '' as $$
declare
  v_places jsonb := coalesce(p -> 'places', '[]'::jsonb);
  e jsonb;
  v_id text;
  v_name text;
  v_site text;
  v_host text;
  v_lat numeric;
  v_lng numeric;
  v_conf numeric;
  v_state text;
  v_row uuid;
  v_n int;
  v_inserted int := 0;
begin
  if jsonb_typeof(v_places) <> 'array' then raise exception 'places must be an array' using errcode = '22023'; end if;
  if jsonb_array_length(v_places) > 500 then raise exception 'at most 500 places a call' using errcode = '22023'; end if;

  for e in select value from jsonb_array_elements(v_places) loop
    v_state := null;
    v_row := null;
    v_id := nullif(e ->> 'overtureId', '');
    v_name := nullif(e ->> 'name', '');
    v_site := regexp_replace(e ->> 'website', '^http://', 'https://', 'i');
    v_host := bestie.host_of(v_site);
    v_lat := (e ->> 'lat')::numeric;
    v_lng := (e ->> 'lng')::numeric;
    v_conf := (e ->> 'confidence')::numeric;
    if v_id is null or v_name is null or char_length(v_name) > 200 or v_host is null or v_site not like 'https://%'
       or v_lat is null or v_lng is null or v_conf is null or v_conf < 0.5 or v_conf > 1 then
      continue;
    end if;

    select state into v_state from bestie.catalogue_intake where route = 'overture' and overture_id = v_id for update;
    if found and v_state <> 'queued' then continue; end if;

    if v_state is null then
      -- The id is already ours (a Ren or Member row that took it, or a place): nothing to do.
      if exists (select 1 from bestie.catalogue_intake q where q.overture_id = v_id)
         or exists (select 1 from bestie.places pl where pl.overture_id = v_id) then
        continue;
      end if;
      -- Ren or Member got there first: their row takes Overture's id and position.
      select q.id into v_row from bestie.catalogue_intake q
        where q.route in ('ren', 'member') and q.state in ('queued', 'taken') and q.overture_id is null
          and bestie.host_of(q.website) = v_host and bestie.normalise_name(q.name) = bestie.normalise_name(v_name)
        order by q.priority, q.created_at, q.id limit 1 for update;
      if v_row is not null then
        update bestie.catalogue_intake
          set overture_id = v_id, lat = v_lat, lng = v_lng, overture_category = e ->> 'category', updated_at = now()
          where id = v_row;
        continue;
      end if;
      -- A place already stored without an Overture id takes it (and the position, when it has none).
      select pl.id into v_row from bestie.places pl
        where pl.overture_id is null and bestie.host_of(pl.website) = v_host
          and bestie.normalise_name(pl.name) = bestie.normalise_name(v_name)
        order by pl.created_at, pl.id limit 1 for update;
      if v_row is not null then
        update bestie.places
          set overture_id = v_id,
              lat = case when lat is null then v_lat else lat end,
              lng = case when lat is null then v_lng else lng end,
              updated_at = now()
          where id = v_row;
        continue;
      end if;
    end if;

    if v_state is not null then
      update bestie.catalogue_intake
        set name = v_name, website = v_site, lat = v_lat, lng = v_lng, area = bestie.area_for(v_lat, v_lng),
            overture_category = e ->> 'category', overture_confidence = v_conf, updated_at = now()
        where route = 'overture' and overture_id = v_id and state = 'queued';
    else
      insert into bestie.catalogue_intake (route, priority, name, website, area, lat, lng, overture_id, overture_category,
          overture_confidence)
        values ('overture', 3, v_name, v_site, bestie.area_for(v_lat, v_lng), v_lat, v_lng, v_id, e ->> 'category', v_conf)
        on conflict (overture_id) where route = 'overture' do nothing;
      get diagnostics v_n = row_count;
      v_inserted := v_inserted + v_n;
    end if;
  end loop;
  return v_inserted;
end $$;

-- Ren's link (priority 1) or a Member's suggestion (priority 2). Answers:
--   - tooMany: a Member's fourth on one Dubai day (checked first);
--   - duplicate: the site's host is already on a place, or on a taken or done Ren or Member row, without an Overture
--     id (R11: a host on an Overture row or place may be another branch; the morning match sorts that out);
--   - queued: a new row, or (R7) a queued Ren or Member row with that host and no Overture id, which is moved up to
--     this route's priority and takes the submitter and note when it has none.
create function bestie.intake_add(p_route text, p_by uuid, p_name text, p_website text, p_area text, p_pillar text,
    p_note text) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  v_host text := bestie.host_of(p_website);
  v_priority smallint := case p_route when 'ren' then 1 else 2 end;
  v_row uuid;
begin
  if p_route is null or p_route not in ('ren', 'member') then
    raise exception 'route must be ren or member' using errcode = '22023';
  end if;
  if v_host is null then raise exception 'a website is required' using errcode = '22023'; end if;
  if p_route = 'member' then
    if p_by is null then raise exception 'a member suggestion needs its member' using errcode = '22023'; end if;
    -- One Member's calls wait on each other, so two at once cannot both be the third.
    perform pg_advisory_xact_lock(hashtextextended('bestie.intake_add:' || p_by::text, 0));
    if (select count(*) from bestie.catalogue_intake
        where route = 'member' and submitted_by = p_by
          and (created_at at time zone 'Asia/Dubai')::date = (now() at time zone 'Asia/Dubai')::date) >= 3 then
      return 'tooMany';
    end if;
  end if;
  if exists (select 1 from bestie.places pl where pl.overture_id is null and bestie.host_of(pl.website) = v_host) then
    return 'duplicate';
  end if;

  select q.id into v_row from bestie.catalogue_intake q
    where q.state = 'queued' and q.route in ('ren', 'member') and q.overture_id is null and bestie.host_of(q.website) = v_host
    order by q.priority, q.created_at, q.id limit 1 for update;
  if v_row is not null then
    update bestie.catalogue_intake
      set priority = least(priority, v_priority), submitted_by = coalesce(submitted_by, p_by), note = coalesce(note, p_note),
          updated_at = now()
      where id = v_row;
    return 'queued';
  end if;

  if exists (select 1 from bestie.catalogue_intake q
             where q.state in ('taken', 'done') and q.route in ('ren', 'member') and q.overture_id is null
               and bestie.host_of(q.website) = v_host) then
    return 'duplicate';
  end if;
  insert into bestie.catalogue_intake (route, priority, name, website, area, pillar, submitted_by, note)
    values (p_route, v_priority, p_name, p_website, p_area, p_pillar, p_by, p_note);
  return 'queued';
end $$;

-- Match a Ren or Member row to Overture: first by website host (an Overture row that is queued, done, or taken by the
-- same run, then a place with an overture_id), but only when exactly one Overture id is on that host (R11: a chain's
-- branches share one), then by normalised name within 1.5 km of the row's area centre. An
-- Overture row already merged into another row is never matched again (R9), so one overture_id is on one row. A match
-- copies Overture's id, position and category onto the row; a queued Overture row it matched, or one taken by the same
-- run, is done, merged (intake_take then leaves it out of the run's rows). Answers whether it matched.
create function bestie.intake_match_overture(p_id uuid) returns boolean
  language plpgsql security invoker set search_path = '' as $$
declare
  v_row bestie.catalogue_intake;
  v_host text;
  v_name text;
  v_c_lat numeric;
  v_c_lng numeric;
  v_ov bestie.catalogue_intake;
  v_pl bestie.places;
  v_ids int := 0;
begin
  select * into v_row from bestie.catalogue_intake where id = p_id for update;
  if not found or v_row.route = 'overture' then return false; end if;
  v_host := bestie.host_of(v_row.website);
  v_name := bestie.normalise_name(v_row.name);
  select c.lat, c.lng into v_c_lat, v_c_lng from bestie.area_centres c where c.area = v_row.area;

  -- How many Overture venues are known on this host: every Overture id on a queue row (any route or state, so a
  -- branch already merged into another row still counts) or on a place.
  if v_host is not null then
    select count(distinct s.overture_id) into v_ids from (
      select o.overture_id from bestie.catalogue_intake o
        where o.overture_id is not null and bestie.host_of(o.website) = v_host
      union all
      select pl.overture_id from bestie.places pl where pl.overture_id is not null and bestie.host_of(pl.website) = v_host) s;
  end if;

  if v_ids = 1 then
    select * into v_ov from bestie.catalogue_intake o
      where o.route = 'overture' and o.outcome is distinct from 'merged'
        and (o.state in ('queued', 'done') or (o.state = 'taken' and o.taken_by_run = v_row.taken_by_run)) and bestie.host_of(o.website) = v_host
      order by o.created_at, o.id limit 1 for update;
    if v_ov.id is null then
      select * into v_pl from bestie.places pl
        where pl.overture_id is not null and bestie.host_of(pl.website) = v_host
        order by pl.created_at, pl.id limit 1;
    end if;
  end if;

  if v_ov.id is null and v_pl.id is null and v_name <> '' and v_c_lat is not null then
    select * into v_ov from bestie.catalogue_intake o
      where o.route = 'overture' and o.outcome is distinct from 'merged'
        and (o.state in ('queued', 'done') or (o.state = 'taken' and o.taken_by_run = v_row.taken_by_run)) and bestie.normalise_name(o.name) = v_name
        and 2 * 6371 * asin(least(1, sqrt(
              power(sin(radians((o.lat - v_c_lat)::float8) / 2), 2)
              + cos(radians(v_c_lat::float8)) * cos(radians(o.lat::float8)) * power(sin(radians((o.lng - v_c_lng)::float8) / 2), 2)))) <= 1.5
      order by power(o.lat - v_c_lat, 2) + power(o.lng - v_c_lng, 2), o.id limit 1 for update;
    if v_ov.id is null then
      select * into v_pl from bestie.places pl
        where pl.overture_id is not null and pl.lat is not null and pl.lng is not null and bestie.normalise_name(pl.name) = v_name
          and 2 * 6371 * asin(least(1, sqrt(
                power(sin(radians((pl.lat - v_c_lat)::float8) / 2), 2)
                + cos(radians(v_c_lat::float8)) * cos(radians(pl.lat::float8)) * power(sin(radians((pl.lng - v_c_lng)::float8) / 2), 2)))) <= 1.5
        order by power(pl.lat - v_c_lat, 2) + power(pl.lng - v_c_lng, 2), pl.id limit 1;
    end if;
  end if;

  if v_ov.id is not null then
    update bestie.catalogue_intake
      set overture_id = v_ov.overture_id, lat = v_ov.lat, lng = v_ov.lng, overture_category = v_ov.overture_category,
          updated_at = now()
      where id = p_id;
    update bestie.catalogue_intake set state = 'done', outcome = 'merged', updated_at = now()
      where id = v_ov.id and (state = 'queued' or (state = 'taken' and taken_by_run = v_row.taken_by_run));
    return true;
  elsif v_pl.id is not null then
    update bestie.catalogue_intake set overture_id = v_pl.overture_id, lat = v_pl.lat, lng = v_pl.lng, updated_at = now()
      where id = p_id;
    return true;
  end if;
  return false;
end $$;

-- Take up to p_limit rows for a run. Rows taken more than 6 hours ago go back to the queue first, one try more; a
-- row at 3 tries has failed. Then the queue is taken by priority, then by how many Members live in the row's area,
-- then oldest first, skipping rows another run holds. Ren and Member rows are matched to Overture, and the rows
-- still taken by this run come back in that order.
create function bestie.intake_take(p_run uuid, p_limit int) returns setof bestie.catalogue_intake
  language plpgsql security invoker set search_path = '' as $$
declare
  v_ids uuid[] := '{}';
  v_id uuid;
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'limit must be 1 to 500' using errcode = '22023';
  end if;

  update bestie.catalogue_intake
    set state = case when tries + 1 >= 3 then 'failed' else 'queued' end, tries = tries + 1, updated_at = now()
    where state = 'taken' and updated_at < now() - interval '6 hours';

  for v_id in
    select i.id from bestie.catalogue_intake i
    where i.state = 'queued'
    order by i.priority, (select count(*) from bestie.members m where m.home_area = i.area) desc, i.created_at, i.id
    limit p_limit
    for update of i skip locked
  loop
    v_ids := v_ids || v_id;
  end loop;

  update bestie.catalogue_intake set state = 'taken', taken_by_run = p_run, updated_at = now() where id = any(v_ids);

  for v_id in select i.id from bestie.catalogue_intake i where i.id = any(v_ids) and i.route in ('ren', 'member')
              order by array_position(v_ids, i.id) loop
    perform bestie.intake_match_overture(v_id);
  end loop;

  return query
    select i.* from bestie.catalogue_intake i
    where i.id = any(v_ids) and i.state = 'taken' and i.taken_by_run = p_run
    order by array_position(v_ids, i.id);
end $$;

-- Drop a row this run holds, with a reason of 1 to 200 characters. Answers dropped or notTaken.
create function bestie.intake_drop(p_run uuid, p_id uuid, p_reason text) returns text
  language plpgsql security invoker set search_path = '' as $$
begin
  if p_reason is null or char_length(p_reason) not between 1 and 200 then
    raise exception 'a reason is 1 to 200 characters' using errcode = '22023';
  end if;
  update bestie.catalogue_intake set state = 'dropped', outcome = p_reason, updated_at = now()
    where id = p_id and state = 'taken' and taken_by_run = p_run;
  if not found then return 'notTaken'; end if;
  return 'dropped';
end $$;

-- Internal: the door records what became of a row (trusted, pending, known or a refusal).
create function bestie.intake_outcome(p_id uuid, p_outcome text) returns void
  language sql security invoker set search_path = '' as $$
  update bestie.catalogue_intake set state = 'done', outcome = p_outcome, updated_at = now() where id = p_id
$$;

revoke execute on function bestie.host_of(text), bestie.normalise_name(text), bestie.intake_upsert_overture(jsonb),
  bestie.intake_add(text, uuid, text, text, text, text, text), bestie.intake_match_overture(uuid),
  bestie.intake_take(uuid, int), bestie.intake_drop(uuid, uuid, text), bestie.intake_outcome(uuid, text)
  from public, anon, authenticated;
grant execute on function bestie.host_of(text), bestie.normalise_name(text), bestie.intake_upsert_overture(jsonb),
  bestie.intake_add(text, uuid, text, text, text, text, text), bestie.intake_match_overture(uuid),
  bestie.intake_take(uuid, int), bestie.intake_drop(uuid, uuid, text), bestie.intake_outcome(uuid, text)
  to service_role;

-- ===== 7. Finds v2: the trusted lane, Overture and manual sources, undo, remove, Google compliance =====
-- Four sweep functions from 20261129000100 are replaced with the same signatures. Lock order, the same in every one:
-- the run row (for no key update), then the place, then its activities. An intake row is written last, by primary key
-- only, after the place: the import (intake_upsert_overture) locks intake then place, so this is the one function
-- that takes them the other way round, and it holds the intake row for as short a time as it can.

-- How many of a run's finds went in by the trusted lane: its places whose trusted-lane approval belongs to the run.
-- A subset of sweep_run_finds' places, so sweep_run_finds - sweep_run_trusted is the run's pending finds.
create function bestie.sweep_run_trusted(p_run uuid) returns integer
  language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from bestie.places pl
  where pl.run_id = p_run
    and exists (select 1 from bestie.catalogue_reviews r
                where r.place_id = pl.id and r.run_id = p_run and r.target = 'place' and r.decision = 'approved'
                  and r.note = 'trusted lane' and r.decided_by is null)
$$;

-- One place find, in one call. Answers a word, never an error for an expected outcome: trusted, added, known,
-- capped, runNotOpen or unknownActivity. p = { runId, placeId (Google's), source, sourceId, intakeId, trusted, name,
-- area, website, sourceUrl, openingHours (from the venue's own site), activities: [{ slug, priceMinAed, priceMaxAed,
-- durationMin, priceSource }], signals: [{ kind, text, evidenceUrl }] }.
--   - source is google (the default, with placeId as sourceId), overture (the Overture id) or manual (the intake row's
--     id, as text: R13, so two branches on one host are never one place by source id; manual places are matched by
--     the host and normalised name below).
--   - The position is never Google's: lat and lng in p are ignored. With an intakeId they come from the intake row,
--     with its overture_id; without one the place has no position.
--   - The same place is the one with this source and id, or this overture_id, or this website host and the same
--     normalised name (never by host when both have an overture_id).
--   - trusted is honoured only for a brand-new place: it is approved by nobody, with one 'trusted lane' review row.
--     Never for a Member suggestion's intake row. The place's area is the intake row's, when it has one.
--   - Caps per run: 30 finds, of which at most 20 trusted; a trusted find past 20 goes pending; a pending find is
--     capped at 10 pending.
--   - With an intakeId, the row records the answer and the place (R2). A capped row goes back to the queue for the
--     next day, and runNotOpen leaves it alone (a stale taken row comes back by itself).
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
      insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, evidence_url, status, run_id)
        select v_id, ci.id, (a ->> 'priceMinAed')::numeric, (a ->> 'priceMaxAed')::numeric, (a ->> 'durationMin')::integer,
          a ->> 'priceSource', case when v_lane = 'trusted' then 'approved' else 'pending' end, v_run
        from jsonb_array_elements(p -> 'activities') a join bestie.catalogue_items ci on ci.slug = a ->> 'slug' and ci.needs_place
        on conflict (place_id, catalogue_item_id) do update
          set price_min_aed = excluded.price_min_aed, price_max_aed = excluded.price_max_aed, duration_min = excluded.duration_min,
            evidence_url = excluded.evidence_url, status = 'pending', run_id = v_run, updated_at = now()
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
    insert into bestie.place_activities (place_id, catalogue_item_id, price_min_aed, price_max_aed, duration_min, evidence_url, status, run_id)
      select v_id, ci.id, (a ->> 'priceMinAed')::numeric, (a ->> 'priceMaxAed')::numeric, (a ->> 'durationMin')::integer,
        a ->> 'priceSource', 'pending', v_run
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

-- Ren removes a place that went in by the trusted lane. Answers removed, notApproved (not found, or not approved) or
-- notTrusted (its latest place review is not the trusted-lane approval). The place and its approved or pending
-- activities become rejected, with review rows shaped like decide_place's. Lock order: the place, then its activities.
create function bestie.remove_trusted_place(p_actor uuid, p_place uuid, p_reason text, p_note text) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  v_place bestie.places;
  v_latest bestie.catalogue_reviews;
begin
  if p_reason = 'bad_run' then
    raise exception 'remove_trusted_place: bad_run is written only by undo_catalogue_run';
  end if;
  select * into v_place from bestie.places where id = p_place for update;
  if not found or v_place.status <> 'approved' then return 'notApproved'; end if;
  select * into v_latest from bestie.catalogue_reviews
    where target = 'place' and place_id = p_place order by decided_at desc, id desc limit 1;
  if v_latest.id is null or v_latest.decision <> 'approved' or v_latest.note is distinct from 'trusted lane'
     or v_latest.decided_by is not null then
    return 'notTrusted';
  end if;

  update bestie.places set status = 'rejected', reviewed_at = now(), reviewed_by = p_actor, updated_at = now()
    where id = p_place;
  insert into bestie.catalogue_reviews (target, place_id, decision, reason, note, run_id, decided_by)
    values ('place', p_place, 'rejected', p_reason, p_note, v_place.run_id, p_actor);
  with r as (
    update bestie.place_activities set status = 'rejected', updated_at = now()
      where place_id = p_place and status in ('approved', 'pending')
      returning catalogue_item_id, run_id)
  insert into bestie.catalogue_reviews (target, place_id, catalogue_item_id, decision, reason, run_id, decided_by)
    select 'place_activity', p_place, catalogue_item_id, 'rejected', p_reason, run_id, p_actor from r;
  return 'removed';
end $$;

-- Undo a finished run: reject its pending finds as bad_run, then (new here) its trusted-lane approvals that are still
-- approved, with their activities, as bad_run, then put back each change it applied, newest first, but only where the
-- field still holds what the run wrote (fields changed since are listed in skipped), then put the content it let
-- through back to held, and last put the intake rows of the places it rejected back in the queue. Same signature and
-- answer as 20261129000100.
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
  v_trusted uuid[] := '{}';
  v_pending_places uuid[] := '{}';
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
  -- activities, the places its changes name and its trusted-lane approvals. Only then are activities and events updated.
  perform 1 from bestie.places
    where id in (select id from bestie.places where run_id = p_run and status = 'pending'
                 union select place_id from bestie.place_activities where run_id = p_run and status = 'pending'
                 union select place_id from bestie.catalogue_changes where run_id = p_run
                 union select place_id from bestie.catalogue_reviews
                   where run_id = p_run and target = 'place' and decision = 'approved' and note = 'trusted lane' and decided_by is null)
    order by id for update;

  with r as (
    update bestie.places set status = 'rejected', reviewed_at = now(), reviewed_by = p_actor, updated_at = now()
      where run_id = p_run and status = 'pending' returning id),
  w as (
    insert into bestie.catalogue_reviews (target, place_id, decision, reason, run_id, decided_by)
      select 'place', id, 'rejected', 'bad_run', p_run, p_actor from r)
  select coalesce(array_agg(id), '{}') into v_pending_places from r;
  v_rejected := v_rejected + cardinality(v_pending_places);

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

  -- The run's trusted-lane approvals still approved are rejected as bad_run, with their approved or pending
  -- activities (a later run may bring them back, pending, like any bad_run). Each counts in rejected.
  with t as (
    update bestie.places set status = 'rejected', reviewed_at = now(), reviewed_by = p_actor, updated_at = now()
      where status = 'approved'
        and id in (select r.place_id from bestie.catalogue_reviews r
                   where r.run_id = p_run and r.target = 'place' and r.decision = 'approved' and r.note = 'trusted lane'
                     and r.decided_by is null)
      returning id),
  w as (
    insert into bestie.catalogue_reviews (target, place_id, decision, reason, run_id, decided_by)
      select 'place', id, 'rejected', 'bad_run', p_run, p_actor from t)
  select coalesce(array_agg(id), '{}') into v_trusted from t;
  v_rejected := v_rejected + cardinality(v_trusted);

  with r as (
    update bestie.place_activities set status = 'rejected', updated_at = now()
      where place_id = any(v_trusted) and status in ('approved', 'pending')
      returning place_id, catalogue_item_id, run_id)
  insert into bestie.catalogue_reviews (target, place_id, catalogue_item_id, decision, reason, run_id, decided_by)
    select 'place_activity', place_id, catalogue_item_id, 'rejected', 'bad_run', coalesce(run_id, p_run), p_actor from r;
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

  -- Last (lock order: run, place, activities, then intake), by primary key: the intake rows whose place this undo
  -- rejected go back to the queue, so the venue is found again (and comes back pending by the bad_run path).
  -- A row another run holds now is left to it.
  update bestie.catalogue_intake set state = 'queued', outcome = null, taken_by_run = null, place_id = null, updated_at = now()
    where id in (select q.id from bestie.catalogue_intake q
                 where q.place_id = any(v_pending_places || v_trusted) and q.state <> 'taken'
                 order by q.id for update);

  update bestie.catalogue_runs set status = 'undone', undone_at = now(), undone_by = p_actor where id = p_run;
  return jsonb_build_object('result', 'undone', 'rejected', v_rejected, 'restored', v_restored, 'skipped', v_skipped, 'held', v_held);
end $$;


-- The daily sweep: Google positions older than 30 days are cleared, but never a position Overture gave (a place with
-- an overture_id). Unfinished runs over 6 hours old fail.
create or replace function bestie.sweep_daily() returns jsonb
  language plpgsql security invoker set search_path = '' as $$
declare
  v_cleared int;
  v_closed int;
begin
  update bestie.places set lat = null, lng = null, updated_at = now()
    where source = 'google' and overture_id is null and fetched_at < now() - interval '30 days'
      and (lat is not null or lng is not null);
  get diagnostics v_cleared = row_count;

  update bestie.catalogue_runs set status = 'failed', error = 'The run didn''t finish.', finished_at = now()
    where status = 'running' and started_at < now() - interval '6 hours';
  get diagnostics v_closed = row_count;

  return jsonb_build_object('cleared', v_cleared, 'closedRuns', v_closed);
end $$;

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
      update bestie.place_activities set price_min_aed = v_min, price_max_aed = v_max, duration_min = v_dur, updated_at = now()
        where place_id = v_act.place_id and catalogue_item_id = v_act.catalogue_item_id;
    end if;
  end loop;

  update bestie.places set
      fetched_at = now(), opening_hours = coalesce(v_hours, opening_hours), status = coalesce(v_new_status, status),
      last_run_id = case when v_changed > 0 then v_run else last_run_id end, updated_at = now()
    where id = v_place.id;
  return jsonb_build_object('changed', v_changed, 'closed', v_closed);
end $$;

-- One-off guard: no position or hours Google gave stays stored (live has no places today, so this is a guard only).
update bestie.places set lat = null, lng = null, opening_hours = null where source = 'google' and overture_id is null;

-- Locked: service_role only (create or replace keeps the replaced functions' grants; stated again for the record).
revoke execute on function bestie.sweep_run_trusted(uuid), bestie.sweep_add_place(jsonb),
  bestie.remove_trusted_place(uuid, uuid, text, text), bestie.undo_catalogue_run(uuid, uuid), bestie.sweep_daily(),
  bestie.sweep_refresh_place(jsonb)
  from public, anon, authenticated;
grant execute on function bestie.sweep_run_trusted(uuid), bestie.sweep_add_place(jsonb),
  bestie.remove_trusted_place(uuid, uuid, text, text), bestie.undo_catalogue_run(uuid, uuid), bestie.sweep_daily(),
  bestie.sweep_refresh_place(jsonb)
  to service_role;
