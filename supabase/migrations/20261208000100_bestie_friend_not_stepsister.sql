-- DEC-052 (2026-12-08): Bestie never suggests Stepsisters, a community not every Member is in.
-- Data only, no schema change. Matches RETIRED_SLUGS and RETITLED in
-- supabase/functions/server/catalogueSeed.ts (a test keeps them equal).
--  - The Stepsisters community meetup is retired, so no plan picks it. Its past Suggestions stay.
--  - The light reach-out names a friend.
--  - The two daily lines that name a Stepsister say "friend". Same rows, so her line history stays.
-- Aborts (and changes nothing) unless each row is found exactly once.
do $friend$
declare n int;
begin
  update bestie.catalogue_items set retired_at = now()
    where slug = 'stepsisters' and retired_at is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'DEC-052: expected 1 live stepsisters item, found %', n; end if;

  update bestie.catalogue_items set title = $t$Message a friend you haven't seen in a while$t$
    where slug = 'reachout' and title = $t$Message a Stepsister you haven't seen$t$;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'DEC-052: expected 1 reachout item with the old title, found %', n; end if;

  update bestie.daily_lines set body = $l$Good energy is contagious. Share some with a friend today. ✨$l$
    where body = $l$Good energy is contagious. Share some with a Stepsister today. ✨$l$;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'DEC-052: expected 1 "Share some with a Stepsister" line, found %', n; end if;

  update bestie.daily_lines set body = $l$Connection counts. Message a friend, or join a Meet up. ✨$l$
    where body = $l$Connection counts. Message a Stepsister, or join a Meet up. ✨$l$;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'DEC-052: expected 1 "Message a Stepsister" line, found %', n; end if;
end $friend$;
