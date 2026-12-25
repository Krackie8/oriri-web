-- Undoes supabase/migrations/20261224000200_bestie_focus_catalogue.sql. Run by hand, in one transaction.
-- Nothing is deleted: her past Suggestions keep their items and places. The focus columns stay (additive).
-- This is one-way: the seven slugs and four places stay (retired and rejected), so going forward again needs a new
-- migration that brings them back, not a second run of the first.
begin;
set local lock_timeout = '5s';

update bestie.catalogue_items set retired_at = now(), updated_at = now()
  where slug in ('coffeefriend', 'colleaguelunch', 'lovedonesdinner', 'callfamily', 'parkfriend', 'parkwalk', 'outdoorgym')
    and retired_at is null;

update bestie.places set status = 'rejected', updated_at = now()
  where source = 'manual' and source_id in ('osm:jlt-park', 'osm:al-barsha-pond-park', 'osm:dubai-hills-park', 'osm:al-sufouh-park');

update bestie.catalogue_items set pillars = '{move}'::bestie.pillar[], updated_at = now() where slug in ('massage', 'sauna', 'soundbath', 'spaday');
update bestie.catalogue_items set pillars = '{mindset,meet_up}'::bestie.pillar[], updated_at = now() where slug = 'listentogether';

update bestie.daily_lines set body = $l$Connection counts. Message a friend, or join a Meet up. ✨$l$
  where body = $l$Connection counts. Message a friend, or plan a coffee together. ✨$l$;

update bestie.daily_lines set goal = 'recharge' where body in (
  $l$What would refill your cup today? Make space for it.$l$,
  $l$Recharging is productive. Protect a quiet hour today.$l$);
update bestie.daily_lines set goal = 'unwind' where body in (
  $l$Let today be a little slower. Unwinding is allowed. 🌸$l$,
  $l$What if the evening was just for you? Plan one calm thing.$l$);
update bestie.daily_lines set goal = 'focus' where body in (
  $l$One clear priority today. Everything else can wait.$l$,
  $l$Focus loves a fresh start: a walk first, then the hard thing.$l$);
update bestie.daily_lines set goal = 'glow' where body in (
  $l$Glow starts inside: water, sleep, and something that makes you smile. ✨$l$,
  $l$Feeling good shows. Do one thing today just because it feels good.$l$);
update bestie.daily_lines set goal = 'connect' where body in (
  $l$Who haven't you talked to in a while? Send her a message today.$l$,
  $l$Good conversations are wellness too. Make time for one. 🌸$l$);
commit;
