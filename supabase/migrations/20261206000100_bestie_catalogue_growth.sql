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
-- touched. A place whose host is already known is not queued again (R7):
--   - a queued or taken Ren or Member row with that host and no Overture id takes Overture's id, position and category;
--   - a place with that host and no Overture id takes the id, and the position when it has none;
--   - any other place or queued row with that host is left as it is.
-- Skipped too: anything without an id, a name, a site, a position or confidence of at least 0.5.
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
      -- Ren or Member got there first: their row takes Overture's id and position.
      select q.id into v_row from bestie.catalogue_intake q
        where q.route in ('ren', 'member') and q.state in ('queued', 'taken') and q.overture_id is null
          and bestie.host_of(q.website) = v_host
        order by q.priority, q.created_at, q.id limit 1 for update;
      if v_row is not null then
        update bestie.catalogue_intake
          set overture_id = v_id, lat = v_lat, lng = v_lng, overture_category = e ->> 'category', updated_at = now()
          where id = v_row;
        continue;
      end if;
      -- A place already stored without an Overture id takes it (and the position, when it has none), unless another
      -- place holds that id.
      select pl.id into v_row from bestie.places pl
        where pl.overture_id is null and bestie.host_of(pl.website) = v_host
          and not exists (select 1 from bestie.places o where o.overture_id = v_id)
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

    if exists (select 1 from bestie.places pl where bestie.host_of(pl.website) = v_host)
       or exists (select 1 from bestie.catalogue_intake q
                  where q.state = 'queued' and bestie.host_of(q.website) = v_host
                    and not (q.route = 'overture' and q.overture_id = v_id)) then
      continue;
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
--   - duplicate: the site's host is already on a place, or on a taken or done row;
--   - queued: a new row, or (R7) a queued row with that host, which is moved up to this route's priority and takes the
--     submitter and note when it has none.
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
  if exists (select 1 from bestie.places pl where bestie.host_of(pl.website) = v_host) then return 'duplicate'; end if;

  select q.id into v_row from bestie.catalogue_intake q
    where q.state = 'queued' and bestie.host_of(q.website) = v_host
    order by q.priority, q.created_at, q.id limit 1 for update;
  if v_row is not null then
    update bestie.catalogue_intake
      set priority = least(priority, v_priority), submitted_by = coalesce(submitted_by, p_by), note = coalesce(note, p_note),
          updated_at = now()
      where id = v_row;
    return 'queued';
  end if;

  if exists (select 1 from bestie.catalogue_intake q where q.state in ('taken', 'done') and bestie.host_of(q.website) = v_host) then
    return 'duplicate';
  end if;
  insert into bestie.catalogue_intake (route, priority, name, website, area, pillar, submitted_by, note)
    values (p_route, v_priority, p_name, p_website, p_area, p_pillar, p_by, p_note);
  return 'queued';
end $$;

-- Match a Ren or Member row to Overture: first by website host (an Overture row that is queued, done, or taken by the
-- same run, then a place with an overture_id), then by normalised name within 1.5 km of the row's area centre. An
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
begin
  select * into v_row from bestie.catalogue_intake where id = p_id for update;
  if not found or v_row.route = 'overture' then return false; end if;
  v_host := bestie.host_of(v_row.website);
  v_name := bestie.normalise_name(v_row.name);
  select c.lat, c.lng into v_c_lat, v_c_lng from bestie.area_centres c where c.area = v_row.area;

  if v_host is not null then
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

  for v_id in select i.id from bestie.catalogue_intake i where i.id = any(v_ids) and i.route in ('ren', 'member') loop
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
