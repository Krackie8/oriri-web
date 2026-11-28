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
