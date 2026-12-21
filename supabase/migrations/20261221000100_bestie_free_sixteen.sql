-- Sixteen free activities (DEC-067), so a free or low-energy day has more to turn over. Additive.
-- Generated from FREE_SEED in supabase/functions/server/catalogueSeed.ts (a test checks it).
insert into bestie.catalogue_items
  (slug, title, pillars, kind, cost_aed, duration_min, energy_fit, goals, is_outdoor, is_light, is_fallback)
values
  ('legsup', 'Legs up, slow breaths', '{move}'::bestie.pillar[], 'gentle', 0, 10, '{low,steady,high}'::bestie.energy[], '{unwind,recharge}'::bestie.goal[], false, false, false),
  ('dance', 'Dance to three songs at home', '{move}'::bestie.pillar[], 'workout', 0, 10, '{steady,high}'::bestie.energy[], '{recharge,glow}'::bestie.goal[], false, false, false),
  ('yogahome', 'Slow yoga flow at home', '{move}'::bestie.pillar[], 'gentle', 0, 15, '{low,steady,high}'::bestie.energy[], '{unwind,recharge,glow}'::bestie.goal[], false, false, false),
  ('homestrength', 'Bodyweight strength at home', '{move}'::bestie.pillar[], 'workout', 0, 15, '{steady,high}'::bestie.energy[], '{focus,glow}'::bestie.goal[], false, false, false),
  ('lentilsoup', 'Warm red lentil soup', '{meal}'::bestie.pillar[], 'meal', 0, 25, '{low,steady,high}'::bestie.energy[], '{unwind,recharge}'::bestie.goal[], false, false, false),
  ('yoghurtbowl', 'Yoghurt bowl with fruit and seeds', '{meal}'::bestie.pillar[], 'meal', 0, 10, '{low,steady,high}'::bestie.energy[], '{glow,focus}'::bestie.goal[], false, false, false),
  ('mezze', 'Mezze plate: hummus, veg, warm bread', '{meal}'::bestie.pillar[], 'meal', 0, 20, '{low,steady,high}'::bestie.energy[], '{connect,unwind,recharge}'::bestie.goal[], false, false, false),
  ('toast', 'Something good on toast', '{meal}'::bestie.pillar[], 'meal', 0, 10, '{low,steady,high}'::bestie.energy[], '{focus,recharge}'::bestie.goal[], false, false, false),
  ('bodyscan', 'Guided body scan', '{mindset}'::bestie.pillar[], 'mindset', 0, 10, '{low,steady,high}'::bestie.energy[], '{unwind,recharge}'::bestie.goal[], false, false, false),
  ('letter', 'Write a short letter to yourself', '{mindset}'::bestie.pillar[], 'mindset', 0, 10, '{low,steady,high}'::bestie.energy[], '{unwind,focus}'::bestie.goal[], false, false, false),
  ('window', 'Ten minutes by a window, phone away', '{mindset}'::bestie.pillar[], 'mindset', 0, 10, '{low,steady,high}'::bestie.energy[], '{unwind,recharge}'::bestie.goal[], false, false, false),
  ('tidy', 'Clear one drawer or your bag', '{mindset}'::bestie.pillar[], 'mindset', 0, 10, '{low,steady,high}'::bestie.energy[], '{focus,recharge}'::bestie.goal[], false, false, false),
  ('photomemory', 'Send a friend a photo of a good memory', '{meet_up}'::bestie.pillar[], 'reach_out', 0, 5, '{low,steady,high}'::bestie.energy[], '{connect,unwind}'::bestie.goal[], false, true, false),
  ('teafriend', 'Tea with a friend, at home or on a call', '{meal,meet_up}'::bestie.pillar[], 'snack', 0, 30, '{low,steady,high}'::bestie.energy[], '{connect,unwind}'::bestie.goal[], false, false, false),
  ('listentogether', 'Listen to a podcast with a friend, then talk', '{mindset,meet_up}'::bestie.pillar[], 'mindset', 0, 30, '{low,steady,high}'::bestie.energy[], '{connect,unwind}'::bestie.goal[], false, false, false),
  ('stretchcall', 'Stretch with a friend on a call', '{move,meet_up}'::bestie.pillar[], 'gentle', 0, 20, '{low,steady,high}'::bestie.energy[], '{connect,recharge}'::bestie.goal[], false, false, false);
update bestie.catalogue_items set intensity = 2 where slug in ('dance', 'homestrength');
