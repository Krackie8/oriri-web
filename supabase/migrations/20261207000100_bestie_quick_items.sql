-- Quick pick-me-ups (DEC-049): six free 5-to-10-minute Catalogue items, any energy.
-- Light but never a fallback, so only a Check-in under 30 minutes picks them; full-day plans are unchanged.
-- Generated from QUICK_SEED in supabase/functions/server/catalogueSeed.ts (a test checks it).
insert into bestie.catalogue_items
  (slug, title, pillars, kind, cost_aed, duration_min, energy_fit, goals, is_outdoor, is_light, is_fallback)
values
  ('quickwalk', '10-minute walk around the block', '{move}'::bestie.pillar[], 'gentle', 0, 10, '{low,steady,high}'::bestie.energy[], '{recharge,unwind,focus}'::bestie.goal[], true, true, false),
  ('coffeebreak', 'Coffee or tea, sitting down, phone away', '{meal}'::bestie.pillar[], 'snack', 0, 10, '{low,steady,high}'::bestie.energy[], '{unwind,recharge}'::bestie.goal[], false, true, false),
  ('waterfruit', 'A glass of water and a piece of fruit', '{meal}'::bestie.pillar[], 'snack', 0, 5, '{low,steady,high}'::bestie.energy[], '{recharge,glow,focus}'::bestie.goal[], false, true, false),
  ('teafortwoclip', 'Ten minutes of a Tea for Two episode', '{mindset}'::bestie.pillar[], 'mindset', 0, 10, '{low,steady,high}'::bestie.energy[], '{unwind,connect,recharge}'::bestie.goal[], false, true, false),
  ('daylight', 'Step outside for five minutes of daylight', '{mindset}'::bestie.pillar[], 'mindset', 0, 5, '{low,steady,high}'::bestie.energy[], '{recharge,focus,unwind}'::bestie.goal[], true, true, false),
  ('callfriend', 'Call or voice-note a friend', '{meet_up}'::bestie.pillar[], 'reach_out', 0, 10, '{low,steady,high}'::bestie.energy[], '{connect,recharge,unwind}'::bestie.goal[], false, true, false);
