/**
 * The free 1-day planner. Turns the visitor's inputs into a flexible checklist
 * (no clock times) for the Pillars she picked, inside the time and budget she has.
 * Every item carries real links so they can follow through: book, cook, watch, listen.
 */
import { links, money } from './config';
import { FITS_TIME, NONE_NEARBY, PILLAR_NAME, fitNote, type Focus } from './focus';

export type Energy = 'Low' | 'Steady' | 'High';
export const ENERGIES: Energy[] = ['Low', 'Steady', 'High'];
export const TIME_CHIPS: { label: string; minutes: number }[] = [
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '1 hr', minutes: 60 },
  { label: '2 hrs', minutes: 120 },
  { label: 'Half day', minutes: 240 },
];

export interface PlanInputs {
  energy: Energy;
  /** The Pillars she picked, in the order she tapped them. */
  focus: Focus[];
  minutes: number;
  budget: number;
  area: string;
  /** What she had swapped out or ticked today when she checked in: for one Pillar, no longer fresh. */
  stale?: string[];
}

export type PlanPillar = 'move' | 'meal' | 'mindset' | 'meetup';
/** The stored Pillar keys, as a plan's rows and the ring have them. */
export const PLAN_PILLAR: Record<Focus, PlanPillar> = { move: 'move', meal: 'meal', mindset: 'mindset', meet_up: 'meetup' };

export interface PlanLink {
  label: string;
  /** Full URL, or a path on this site such as '/episodes'. */
  url: string;
}

/** Shown to a visitor under a place activity, where a Member sees "Places near you". */
export const VISITOR_VENUE_NOTE = 'Join to see places near you';

export interface PlanItem {
  id: string;
  /** A Member's: the Catalogue item it comes from (a visitor's `id` is that already). */
  slug?: string;
  /** For her one Pillar, where Bestie ranked it: 1 is Bestie's pick. Null or missing for any other card. */
  choiceRank?: number | null;
  pillar: PlanPillar;
  label: string; // Move / Meal / Me Time / Meet
  title: string;
  venue: string;
  reason: string;
  /** Typical cost used for budget checks (middle of the range). 0 = free. */
  cost: number;
  /** Shown to the visitor: "Free" or an average range like "AED 50–80". */
  priceLabel: string;
  minutes: number;
  links: PlanLink[];
  /** Optional in-app guidance (e.g. journal prompts). */
  steps?: string[];
  /** Best time of day, e.g. "Go after 6pm, when it cools down". */
  timing?: string;
  /** How it felt to a Member, as Bestie has it (DEC-068). A visitor's stays on her device. */
  feel?: 'loved' | 'ok' | 'skip' | null;
  /** A visitor's place activity: the line that points her to Joining for named places. Never set for a Member. */
  venueNote?: string;
  /** A Member's place activity: up to three venues near her, nearest first (no prices or hours). */
  places?: { id: string; name: string; area: string | null; km: number; mapsUrl: string }[];
  /** Set for a place activity: 'none' means no venue is checked near her. Null/absent for anything else. */
  placeScope?: 'nearby' | 'none' | null;
  /** Round-trip travel minutes; 0 or absent when none. */
  travelMin?: number;
  /** A map search shown when no venue is. */
  searchUrl?: string | null;
  /** Her Completion's id once ticked; "Where did you go?" is saved against it. */
  completionId?: string;
  /** A Member's Suggestion from Bestie (#72): when she can tick it, whether it needs a Reflection, her Completion. */
  proof?: { readyAt?: string; needsReflection: boolean; done: { completionId: string; at: string; reflection?: string | null; went?: string | null } | null };
}

type Kind = 'workout' | 'gentle' | 'recovery' | 'treat' | 'meal' | 'snack' | 'mindset' | 'meetup';

/** The Pillar each kind of activity is for. Recovery (sauna, massage, spa) and treats (nails, a bookshop) are Me Time. */
const PILLAR_OF: Record<Kind, Focus> = {
  workout: 'move',
  gentle: 'move',
  meal: 'meal',
  snack: 'meal',
  mindset: 'mindset',
  recovery: 'mindset',
  treat: 'mindset',
  meetup: 'meet_up',
};

interface Option {
  key: string;
  kind: Kind;
  title: string;
  /** Where it happens when there's no named place (or it's at home). */
  place: (area: string) => string;
  /** Average price range in local currency; omit for free things. */
  range?: [number, number];
  min: number;
  max: number;
  /** Minimum total time before this option is offered. */
  needs: number;
  /** How well it suits each energy level (missing = not offered at that energy). */
  fit: Partial<Record<Energy, number>>;
  /** Map search used when there's no named place nearby. */
  search?: string;
  /** Extra links (videos, podcasts). */
  links?: () => PlanLink[];
  steps?: string[];
  /** The Pillars it covers when there are two, as its Catalogue item has them. Otherwise its kind says which. */
  pillars?: Focus[];
  /** A visitor's place and steps are not on a Member's card for it, which shows its title only. */
  visitorOnly?: boolean;
  /** Outdoors: timed around the heat and sunset. */
  outdoor?: boolean;
}

const near = (area: string) => (area && area !== 'Somewhere else' ? `near ${area}` : 'near you');
const home = (what: string) => () => what;

/* ── Options ─────────────────────────────────────────────────────────────
 * Edit titles, prices and links here. Named places come from the server's approved venues, never from here.
 */
const OPTIONS: Option[] = [
  // Move · workouts
  { key: 'matpilates', kind: 'workout', title: 'Mat Pilates flow', place: home('At home · follow-along video'), min: 15, max: 30, needs: 0, fit: { Steady: 3, High: 2 },
    links: () => [{ label: 'Watch the video', url: links.youtube('Move With Nicole 20 minute mat pilates') }] },
  { key: 'runclub', kind: 'workout', title: 'Community run club', place: (a) => `Free group run ${near(a)}`, min: 45, max: 60, needs: 60, fit: { High: 4, Steady: 2 }, pillars: ['move', 'meet_up'],
    links: () => [], search: 'free run club', outdoor: true },
  { key: 'hotclass', kind: 'workout', title: 'Hot workout class', place: (a) => `Heated studio ${near(a)}`, range: [90, 140], min: 45, max: 60, needs: 60, fit: { High: 5 }, search: 'hot yoga hot pilates studio' },
  { key: 'reformer', kind: 'workout', title: 'Reformer Pilates', place: (a) => `Reformer studio ${near(a)}`, range: [140, 200], min: 50, max: 55, needs: 60, fit: { Steady: 4, High: 3 }, search: 'reformer pilates studio' },
  { key: 'strength', kind: 'workout', title: 'Strength class', place: (a) => `Boutique gym ${near(a)}`, range: [100, 150], min: 45, max: 50, needs: 60, fit: { High: 5, Steady: 1 }, search: 'boutique gym strength class' },
  { key: 'swim', kind: 'workout', title: 'Easy lap swim', place: (a) => `Pool ${near(a)}`, range: [30, 60], min: 30, max: 45, needs: 30, fit: { Steady: 4, High: 2, Low: 1 }, search: 'public swimming pool day pass' },
  // Move · gentle
  { key: 'stretch', kind: 'gentle', title: 'Gentle stretch & breathwork', place: home('At home · follow-along video'), min: 10, max: 30, needs: 0, fit: { Low: 4, Steady: 1, High: 1 },
    links: () => [{ label: 'Watch the video', url: links.youtube('Yoga With Adriene 20 minute stretch') }] },
  { key: 'walk', kind: 'gentle', title: 'Sunset walk', place: (a) => `Beach path or park ${near(a)}`, min: 20, max: 45, needs: 45, fit: { Low: 4, Steady: 3, High: 1 }, search: 'park walking track', outdoor: true },
  { key: 'yoga', kind: 'gentle', title: 'Yoga class', place: (a) => `Yoga studio ${near(a)}`, range: [80, 120], min: 60, max: 75, needs: 90, fit: { Low: 2, Steady: 4 }, search: 'yoga studio' },
  // Me Time · recovery
  { key: 'sauna', kind: 'recovery', title: 'Sauna & cold plunge', place: (a) => `Recovery studio ${near(a)}`, range: [100, 160], min: 45, max: 60, needs: 90, fit: { Low: 4, Steady: 3, High: 4 }, search: 'sauna cold plunge recovery' },
  { key: 'soundbath', kind: 'recovery', title: 'Sound bath', place: (a) => `Wellness studio ${near(a)}`, range: [100, 180], min: 60, max: 75, needs: 90, fit: { Low: 5, Steady: 3, High: 1 }, search: 'sound bath meditation' },
  { key: 'massage', kind: 'recovery', title: '60-minute massage', place: (a) => `Spa ${near(a)}`, range: [250, 400], min: 60, max: 75, needs: 120, fit: { Low: 5, Steady: 4, High: 4 }, search: 'massage spa' },
  { key: 'spaday', kind: 'recovery', title: 'Spa afternoon: hammam & massage', place: (a) => `Hotel spa ${near(a)}`, range: [450, 700], min: 150, max: 180, needs: 300, fit: { Low: 5, Steady: 4, High: 3 }, search: 'hotel spa hammam' },
  // Me Time · treats
  { key: 'manipedi', kind: 'treat', title: 'Mani-pedi', place: (a) => `Nail spa ${near(a)}`, range: [150, 250], min: 60, max: 75, needs: 180, fit: { Low: 4, Steady: 3, High: 3 }, search: 'nail spa' },
  { key: 'bookshop', kind: 'treat', title: 'Browse a bookshop, bring one home', place: (a) => `Bookshop ${near(a)}`, range: [40, 70], min: 30, max: 45, needs: 120, fit: { Low: 3, Steady: 3, High: 2 }, search: 'bookshop' },

  // Meal
  { key: 'fridge', kind: 'meal', title: '10-minute veggie omelette', place: home('Recipe · from your fridge'), min: 10, max: 15, needs: 0, fit: { Low: 3, Steady: 3, High: 3 },
    links: () => [{ label: 'Watch on YouTube', url: links.recipe('quick veggie omelette') }] },
  { key: 'oats', kind: 'meal', title: 'Protein overnight oats', place: home('Recipe · free to follow'), min: 10, max: 15, needs: 0, fit: { Low: 2, Steady: 3, High: 3 },
    links: () => [{ label: 'Watch on YouTube', url: links.recipe('protein overnight oats') }] },
  { key: 'glowbowl', kind: 'meal', title: 'Glow bowl: salmon, greens, avocado', place: home('Recipe · free to follow'), min: 15, max: 25, needs: 0, fit: { Low: 3, Steady: 3, High: 3 },
    links: () => [{ label: 'Watch on YouTube', url: links.recipe('salmon avocado bowl') }] },
  { key: 'bowl', kind: 'meal', title: 'Healthy grain or poke bowl', place: (a) => `Healthy café ${near(a)}`, range: [45, 75], min: 30, max: 40, needs: 60, fit: { Low: 3, Steady: 3, High: 3 }, search: 'healthy poke bowl cafe' },
  { key: 'brunch', kind: 'meal', title: 'Slow brunch', place: (a) => `Café ${near(a)}`, range: [80, 140], min: 60, max: 90, needs: 120, fit: { Low: 3, Steady: 3, High: 2 }, search: 'healthy brunch cafe' },
  { key: 'lunch', kind: 'meal', title: 'Long, healthy lunch', place: (a) => `Restaurant ${near(a)}`, range: [120, 220], min: 75, max: 90, needs: 240, fit: { Low: 3, Steady: 3, High: 3 }, search: 'healthy restaurant' },
  // Meal · snacks
  { key: 'smoothiehome', kind: 'snack', title: 'Iced matcha or berry smoothie', place: home('Recipe · 5 minutes at home'), min: 10, max: 15, needs: 0, fit: { Low: 3, Steady: 3, High: 3 },
    links: () => [{ label: 'Watch on YouTube', url: links.recipe('iced matcha latte berry smoothie') }] },
  { key: 'juice', kind: 'snack', title: 'Fresh juice or iced matcha', place: (a) => `Café ${near(a)}`, range: [25, 40], min: 15, max: 30, needs: 0, fit: { Low: 3, Steady: 3, High: 3 }, search: 'fresh juice matcha cafe' },

  // Me Time
  { key: 'teafortwo', kind: 'mindset', title: 'Tea for Two: pick an episode', place: home('Podcast · Renee & Amanda'), min: 25, max: 45, needs: 60, fit: { Low: 3, Steady: 3, High: 3 },
    links: () => [
      { label: 'Watch on YouTube', url: 'https://www.youtube.com/@Renreset' },
      { label: 'Listen on Spotify', url: 'https://open.spotify.com/show/2dtKfW2MpiAAEbfM18m64r' },
    ] },
  { key: 'podcast', kind: 'mindset', title: 'The Mel Robbins Podcast', place: home('Podcast · self-development'), min: 15, max: 30, needs: 30, fit: { Steady: 3, High: 4 },
    links: () => [
      { label: 'Watch on YouTube', url: links.youtube('The Mel Robbins Podcast') },
      { label: 'Listen on Spotify', url: links.spotify('The Mel Robbins Podcast') },
    ] },
  { key: 'book', kind: 'mindset', title: 'Atomic Habits, one chapter', place: home('Book · free summary'), min: 15, max: 30, needs: 30, fit: { Steady: 3, High: 3 },
    links: () => [
      { label: 'Watch on YouTube', url: links.youtube('Atomic Habits James Clear summary') },
      { label: 'Listen on Spotify', url: links.spotify('Atomic Habits James Clear') },
    ] },
  { key: 'sleep', kind: 'mindset', title: 'Read: how to sleep deeper', place: home('Article · on your phone'), min: 5, max: 10, needs: 0, fit: { Low: 4, Steady: 2 },
    links: () => [{ label: 'Read the article', url: 'https://www.sleepfoundation.org/sleep-hygiene' }] },
  { key: 'journal', kind: 'mindset', title: 'Five-minute journal', place: home('Notebook or notes app'), min: 5, max: 15, needs: 0, fit: { Low: 3, Steady: 3, High: 2 },
    links: () => [], steps: ["Three things I'm grateful for", 'What would make today feel good?', "One kind thing I'll do for myself"] },

  // Meet. No Stepsisters meetup: Bestie never suggests Stepsisters (DEC-052).
  { key: 'friendwalk', kind: 'meetup', title: 'Walk-and-talk with a friend', place: (a) => `Beach path or park ${near(a)}`, min: 30, max: 45, needs: 30, fit: { Low: 2, Steady: 3, High: 3 }, pillars: ['move', 'meet_up'], search: 'beach walk park', outdoor: true },
  { key: 'reachout', kind: 'meetup', title: "Message a friend you haven't seen in a while", place: home('On your phone'), min: 5, max: 5, needs: 0, fit: { Low: 1, Steady: 1, High: 1 },
    steps: ['Think of a friend you miss', 'Send a hello, or a photo of a good day together', 'Keep it short. Hello is enough'], visitorOnly: true },
  { key: 'teafriend', kind: 'meetup', title: 'Tea with a friend, at home or on a call', place: () => HOME_ITEMS.teafriend.venue, min: 30, max: 30, needs: 0, fit: { Low: 3, Steady: 3, High: 3 }, pillars: ['meal', 'meet_up'] },
  { key: 'callfamily', kind: 'meetup', title: 'Call someone in your family', place: () => HOME_ITEMS.callfamily.venue, min: 10, max: 10, needs: 0, fit: { Low: 1, Steady: 1, High: 1 } },
  { key: 'coffeefriend', kind: 'meetup', title: 'Coffee with a friend', place: (a) => `Café ${near(a)}`, range: [25, 40], min: 45, max: 45, needs: 60, fit: { Low: 3, Steady: 3, High: 3 }, search: 'cafe coffee', visitorOnly: true },
];

/** Every option's key: the Catalogue's slugs come from these (supabase/functions/server/catalogueSeed.ts). */
export const OPTION_KEYS: string[] = OPTIONS.map((o) => o.key);

const pillarsOf = (o: Option): Focus[] => o.pillars ?? [PILLAR_OF[o.kind]];
/** The Pillars each option covers. catalogueSeed.test.ts holds them to the Catalogue's. */
export const OPTION_PILLARS: Record<string, Focus[]> = Object.fromEntries(OPTIONS.map((o) => [o.key, pillarsOf(o)]));

const costOf = (o: Option) => (o.range ? Math.round((o.range[0] + o.range[1]) / 2) : 0);
/** Budget checks use the top of the range, so the plan never runs over. */
const maxOf = (o: Option) => o.range?.[1] || 0;
export const rangeLabel = (r?: [number, number]) => (r ? `${money(r[0])}–${r[1]}` : 'Free');

/* ── Dubai-aware timing ──────────────────────────────────────────────────
 * Approximate sunset by month, and the hot months when outdoor plans move to the evening.
 */
const SUNSET = ['6:00pm', '6:20pm', '6:30pm', '6:40pm', '6:55pm', '7:10pm', '7:10pm', '6:55pm', '6:30pm', '6:00pm', '5:35pm', '5:35pm'];
const HOT_MONTHS = [4, 5, 6, 7, 8, 9]; // May to October (0 = January)
let NOW = new Date();
const isHot = () => HOT_MONTHS.includes(NOW.getMonth());

function timingFor(o: Option): string | undefined {
  const sunset = SUNSET[NOW.getMonth()];
  if (o.outdoor) return isHot() ? `Go after ${sunset} sunset, when it cools down. Too hot before.` : `Lovely any time today. Sunset is around ${sunset}.`;
  if (o.key === 'swim' && isHot()) return 'An indoor or shaded pool keeps this cool at midday.';
  if ((o.kind === 'recovery' || o.kind === 'workout') && o.range && isHot()) return 'Indoors and air-conditioned, so any time works.';
  return undefined;
}

function score(o: Option, i: PlanInputs, cap: number) {
  let s = (o.fit[i.energy] || 0) * 3;
  if (o.outdoor && isHot()) s -= 4; // in summer, prefer indoor picks
  s += o.needs / 120; // richer experience when time allows
  // They told us their budget: use it. A paid pick that fits beats a free one,
  // and picks closer to what is left of it rank higher (the cap is never crossed).
  if (o.range && i.budget > 0) s += 1 + 2 * Math.min(1, maxOf(o) / Math.max(cap, 1));
  return s;
}

/** She set a budget, and `f` has paid places for her energy, but none fits her whole time and budget. */
const noneNearby = (f: Focus, i: PlanInputs) => i.budget > 0 && suiting(f, i).some((o) => o.range) && !fitting(f, i, i.minutes, i.budget).some((o) => o.range);

/** "Why this for you" for a card under `f`: a word on her energy or the activity, then what she asked for, as a Member reads it. */
function reasonFor(o: Option, i: PlanInputs, f: Focus): string {
  const atHome = !o.search && !o.outdoor;
  const lines: Partial<Record<Kind, string>> = {
    workout: { High: 'You said high energy, so this one makes you work.', Steady: 'You said steady energy, so it’s a moderate pace, not a sweat-fest.', Low: 'You said low energy, so take this one slowly.' }[i.energy],
    gentle: i.energy === 'Low' ? 'You said low energy, so no HIIT today. Gentle still counts.' : `You said ${i.energy.toLowerCase()} energy, so this keeps you moving without draining you.`,
    recovery: i.energy === 'Low' ? 'You said low energy, so your body gets to recover.' : 'Time to switch off and be looked after.',
    treat: 'Your day has room for something just for you.',
    snack: 'A little pick-me-up.',
    mindset: i.energy === 'Low' ? 'Easy on a tired brain.' : 'Something for your mind.',
  };
  return [atHome && noneNearby(f, i) ? NONE_NEARBY : undefined, lines[o.kind], FITS_TIME].filter(Boolean).join(' ');
}

/**
 * Where an option happens and its follow-through links, for her area. No venue is ever named here: a Member's
 * places come from the server's shortlist, and a visitor sees the generic place and a map search.
 */
function present(o: Option, area: string): { venue: string; links: PlanLink[] } {
  const extra = o.links?.() || [];
  const venue = o.place(area);
  if (!o.search) return { venue, links: extra };
  return { venue, links: [{ label: o.range ? 'Find & book nearby' : 'Find one nearby', url: links.maps(o.search, area) }, ...extra] };
}

/** The Five-minute journal's questions. A Member gets a different set each day; the first is the option's own. */
export const JOURNAL_PROMPTS: string[][] = [
  ["Three things I'm grateful for", 'What would make today feel good?', "One kind thing I'll do for myself"],
  ['What went well yesterday?', "What am I looking forward to?", 'One thing I can let go of today'],
  ['How do I feel right now, in one word?', 'What does that feeling need from me?', 'One small thing that would help'],
  ['Who or what made me smile this week?', 'What did I like about that moment?', 'How could I have more of it?'],
  ['What am I proud of this week?', 'What was harder than I expected?', "What would I say to a friend who'd done the same?"],
  ['Where did I feel most like myself lately?', 'What was I doing?', 'When can I do it again?'],
  ['What is taking up space in my head?', 'Which part of it is mine to solve?', 'One next step, or permission to rest'],
];

const journalPrompts = (date: string) => {
  const n = Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return JOURNAL_PROMPTS[n % JOURNAL_PROMPTS.length];
};

/**
 * The place, links, steps and price label for an option by its key (a Catalogue slug), or null
 * when the key has no option in code (an item Ren added in Admin) or only a visitor's. With her plan's `date`, equally good
 * places and the journal's questions change from day to day, and stay put within one.
 */
/** Server-only quick items (DEC-049) that borrow an option's links: ten minutes of Tea for Two opens its episodes. */
const PRESENT_AS: Record<string, string> = { teafortwoclip: 'teafortwo' };

/**
 * The free sixteen (DEC-067), then the two Meets that need no place: how each shows in a Member's plan. The Catalogue holds their time, energy and
 * goals; a visitor's plan takes only the tea with a friend and the call to family.
 */
const watch = (phrase: string): Pick<HomeItem, 'links'> => ({ links: [{ label: 'Watch on YouTube', url: links.youtube(phrase) }] });
/** `search`: what to look for on the map near her. A place activity's venue is never shown: its card lists the places. */
interface HomeItem { venue: string; links?: PlanLink[]; steps?: string[]; search?: string }
export const HOME_ITEMS: Record<string, HomeItem> = {
  legsup: { venue: 'At home · wall, chair or sofa', steps: ['Rest your legs up a wall or on a chair', 'Breathe in for four, out for six', 'Pregnant, or not comfy flat? Sit propped on cushions, feet up'] },
  dance: { venue: 'At home · your own playlist', steps: ['Pick three songs you love', 'Move however you like, big or small', 'Slow down for the last one'] },
  yogahome: { venue: 'At home · follow-along video', ...watch('15 minute slow gentle yoga flow for beginners') },
  homestrength: { venue: 'At home · follow-along video', ...watch('15 minute beginner bodyweight strength no jumping no equipment') },
  lentilsoup: { venue: 'Recipe · free to follow', ...watch('easy red lentil soup') },
  yoghurtbowl: { venue: 'At home · from your fridge', steps: ['Spoon out any yoghurt you like, dairy or plant-based', 'Add whatever fruit you have', 'Top with seeds, nuts or oats'] },
  mezze: { venue: 'At home · nothing to cook', steps: ['Spoon out the hummus; shop-bought is fine', 'Slice any veg you have', "Warm the bread, then sit down and share it, or don't"] },
  toast: { venue: 'At home · from your kitchen', steps: ['Toast any bread you like', 'Top it with eggs, beans, cheese or avocado', 'Add lemon, herbs or chilli, and eat it sitting down'] },
  bodyscan: { venue: 'At home · guided audio', ...watch('10 minute guided body scan relaxation') },
  letter: { venue: 'Notebook or notes app', steps: ['Start with "Dear me, lately..."', "Write what you'd tell a friend in your place", "Keep it or tear it up. It's only for you"] },
  window: { venue: 'At home · any window', steps: ['Put your phone in another room', 'Sit and look out', "Notice three things you'd usually miss"] },
  tidy: { venue: 'At home · one small space', steps: ['Pick the smallest one and empty it', 'Put back only what you use', 'Stop there. One is enough'] },
  photomemory: { venue: 'On your phone', steps: ['Scroll back to a photo that makes you smile', 'Send it to a friend or family', 'Add one line: "This made me think of you"'] },
  teafriend: { venue: 'At home · or over a call', steps: ['Ask a friend, neighbour or flatmate: "Tea today?"', 'Make a drink and something small to eat', "Can't meet? Have it together on a call"] },
  listentogether: { venue: 'On a call · or side by side', steps: ['Pick an episode and call a friend', 'Both play the first 15 minutes', 'Talk about the bit that stayed with you'] },
  stretchcall: { venue: 'At home · on a call', steps: ['Ask a friend: "Free for 20 minutes today?"', 'Take turns choosing an easy stretch', 'Camera off is fine. Stop at anything that hurts'] },
  lovedonesdinner: { venue: 'At home · or wherever you gather', steps: ['Ask someone you love: "Dinner tonight?"', 'Phones in another room', 'Far away? Eat together on a call'] },
  callfamily: { venue: 'On your phone', steps: ['Pick someone you miss', 'Call, or leave a voice note', 'Ask about their day before you tell yours'] },
  // Free Moves and Meets (12-25).
  waterstroll: { venue: 'By the water', steps: ['Walk slower than you normally would', 'Sit down when you find a good view', 'Turn back whenever you like'] },
  mallwalk: { venue: 'Any mall near you', search: 'shopping mall', steps: ['Wear comfy shoes', 'Do one slow lap. Window-shopping counts', 'Sit down for a minute before you leave'] },
  restyoga: { venue: 'At home · follow-along video', ...watch('15 minute restorative yoga for beginners') },
  taichi: { venue: 'At home · follow-along video', ...watch('10 minute tai chi for beginners') },
  indoorwalk: { venue: 'At home · hallway, balcony or on the spot', steps: ['Press play on something you like', 'Walk up and down, or on the spot', 'Keep it easy. You should be able to chat'] },
  bedstretch: { venue: 'At home · in bed', steps: ['Hug one knee in, then the other', 'Let both knees fall to one side, then the other', 'Pregnant, or not comfy flat? Lie on your side. Stop at anything that hurts'] },
  deskstretch: { venue: 'At your desk · or anywhere you sit', steps: ['Roll your shoulders, then circle your wrists', 'Turn your head slowly to each side', 'Stand up and reach for the ceiling. Stop at anything that hurts'] },
  sunsetfriend: { venue: 'By the water', steps: ['Ask a friend: "Sunset today?"', 'Get there 20 minutes early, with a blanket and a flask', 'Phones away once it starts'] },
  galleryfriend: { venue: 'A gallery', steps: ['Most galleries close on Sundays, so check first', 'See one or two, not all of them', 'Each pick a favourite and say why'] },
  gamesfriend: { venue: 'At home · yours or theirs', steps: ['Ask a friend: "Game tonight?"', 'No board game? Use a pack of cards or a trivia quiz', 'Whoever loses makes the tea'] },
  sidebyside: { venue: 'At home · or a library', steps: ["Each bring one thing you've been putting off", 'Work quietly for 40 minutes', 'Tell each other what you got done'] },
  swapfriend: { venue: 'At home · yours or theirs', steps: ['Each pick a few things you no longer use', 'Lay them out and swap what you like', "Take back what's left"] },
  watchfriend: { venue: 'On a call · or on the same sofa', steps: ['Pick an episode you can both watch', 'Call, count to three and press play', 'Stay on for a chat when it ends'] },
  onlinegame: { venue: 'On your phone · over a call', links: [{ label: 'Play on skribbl.io', url: 'https://skribbl.io/' }], steps: ['Make a private room', 'Send your friends the link', 'Take turns to draw and guess'] },
};

export function presentOption(key: string, area: string, date = ''): { venue: string; links: PlanLink[]; steps?: string[]; priceLabel: string } | null {
  const h = HOME_ITEMS[key];
  if (h) return { venue: h.venue, links: h.search ? [{ label: 'Find one nearby', url: links.maps(h.search, area) }] : (h.links ?? []), steps: h.steps, priceLabel: 'Free' };
  const o = OPTIONS.find((x) => x.key === (PRESENT_AS[key] ?? key));
  if (!o || o.visitorOnly) return null;
  const { venue, links: l } = present(o, area);
  return { venue, links: l, steps: date && o.key === 'journal' ? journalPrompts(date) : o.steps, priceLabel: rangeLabel(o.range) };
}

function toItem(o: Option, dur: number, i: PlanInputs, f: Focus): PlanItem {
  const { venue, links: itemLinks } = present(o, i.area);
  return {
    id: o.key,
    pillar: PLAN_PILLAR[f],
    label: PILLAR_NAME[f],
    title: o.title,
    venue,
    reason: reasonFor(o, i, f),
    venueNote: o.search ? VISITOR_VENUE_NOTE : undefined,
    cost: costOf(o),
    priceLabel: rangeLabel(o.range),
    minutes: dur,
    links: itemLinks,
    steps: o.steps ?? HOME_ITEMS[o.key]?.steps,
    timing: timingFor(o),
  };
}

export interface Plan {
  /** For one Pillar: Bestie's pick, then the other recommendations. She need not do them all, so its totals are only a sum. */
  items: PlanItem[];
  total: number;
  totalLabel: string;
  minutes: number;
  /** Why a Pillar she picked has no card. */
  note?: string | null;
}

/**
 * Only what she picked, as the server's `allowedFor` has it: an option that covers two Pillars is for Meet picked alone.
 * Beside other Pillars each gets its own card. The server lets a shared one fill two when separate cards do not fit;
 * here none is shorter than the quickest of all four together, so it never could (engine.test.ts).
 */
const allowed = (o: Option, f: Focus, i: PlanInputs) =>
  pillarsOf(o).length === 1 ? pillarsOf(o)[0] === f : f === 'meet_up' && i.focus.length === 1 && pillarsOf(o).includes(f);

/** What she may have under a Pillar and suits her energy. */
const suiting = (f: Focus, i: PlanInputs) => OPTIONS.filter((o) => allowed(o, f, i) && (o.fit[i.energy] || 0) > 0);

/** The least time a day needs for something in a Pillar. The quickest one is free in every Pillar. */
const quickest = (f: Focus, i: PlanInputs) => Math.min(...suiting(f, i).map((o) => Math.max(o.min, o.needs)));

/** What fits `room` minutes and `cap` money in a Pillar, best first. */
const fitting = (f: Focus, i: PlanInputs, room: number, cap: number) =>
  suiting(f, i)
    .filter((o) => o.needs <= i.minutes && o.min <= room && maxOf(o) <= cap)
    .sort((a, b) => score(b, i, cap) - score(a, i, cap));

const MOST = 3;

/**
 * One Pillar: Bestie's pick and up to two others, each fitting on its own, as the server's `pickOne` has it. Only fresh ones,
 * with a free one among them when one fits; when nothing fresh is left, the best of the rest alone. Resting, and a gentle one
 * after two hard Move days, are for Members only: they need her past days, and a visitor's are not recorded.
 */
function ideasFor(f: Focus, i: PlanInputs): PlanItem[] {
  const all = fitting(f, i, i.minutes, Math.max(0, i.budget));
  const fresh = all.filter((o) => !i.stale?.includes(o.key));
  const top = fresh.length ? fresh.slice(0, MOST) : all.slice(0, 1);
  const free = fresh.find((o) => !o.range);
  if (free && !top.includes(free)) top[top.length - 1] = free;
  return top.map((o, n) => ({ ...toItem(o, Math.min(o.max, i.minutes), i, f), choiceRank: n + 1 }));
}

/** Two or more: a card for each that fits, in the order she tapped them. */
function oneEach(i: PlanInputs): PlanItem[] {
  const chosen: { o: Option; f: Focus; dur: number }[] = [];
  let left = i.minutes;
  let cap = Math.max(0, i.budget);
  i.focus.forEach((f, n) => {
    // Hold back the quickest pick of each Pillar still to come, as long as something here still fits beside it.
    let room = left;
    for (const later of i.focus.slice(n + 1)) {
      const hold = quickest(later, i);
      if (fitting(f, i, room - hold, cap).length) room -= hold;
    }
    const o = fitting(f, i, room, cap)[0];
    if (!o) return;
    chosen.push({ o, f, dur: o.min });
    left -= o.min;
    cap -= maxOf(o);
  });

  // Stretch items toward their max (Move first, then the rest evenly); what's left is simply not planned
  for (const c of chosen.filter((x) => x.f === 'move')) {
    const add = Math.min(left, c.o.max - c.dur);
    c.dur += add;
    left -= add;
  }
  while (left > 0) {
    const open = chosen.filter((c) => c.dur < c.o.max);
    if (!open.length) break;
    const step = Math.max(5, Math.floor(left / open.length / 5) * 5);
    for (const c of open) {
      const add = Math.min(step, c.o.max - c.dur, left);
      c.dur += add;
      left -= add;
      if (left <= 0) break;
    }
  }
  return chosen.map(({ o, f, dur }) => toItem(o, dur, i, f));
}

/** Her day for the Pillars she picked: one card each, or for a single Pillar a pick and up to two others. */
export function buildPlan(i: PlanInputs, now = new Date()): Plan {
  NOW = now;
  const one = i.focus.length === 1;
  const items = one ? ideasFor(i.focus[0], i) : oneEach(i);
  const covered = i.focus.filter((f) => items.some((x) => x.pillar === PLAN_PILLAR[f]));
  return { ...summarise(items), note: fitNote(i.focus, covered, i.minutes, one ? quickest(i.focus[0], i) : 0) };
}

function summarise(items: PlanItem[]): Pick<Plan, 'items' | 'total' | 'totalLabel' | 'minutes'> {
  const ranges = items.map((x) => OPTIONS.find((o) => o.key === x.id)?.range).filter(Boolean) as [number, number][];
  const lo = ranges.reduce((s, r) => s + r[0], 0);
  const hi = ranges.reduce((s, r) => s + r[1], 0);
  return { items, total: items.reduce((s, x) => s + x.cost, 0), totalLabel: hi ? rangeLabel([lo, hi]) : 'Free', minutes: items.reduce((s, x) => s + x.minutes, 0) };
}

/**
 * "Not feeling it?": replace one pick with the next best option of the same Pillar (the same kind first) that
 * still fits the time and budget. `skipped` keeps earlier swaps out so the visitor sees something new each tap.
 * Returns null when there's nothing else that fits.
 */
export function swapItem(i: PlanInputs, plan: Plan, id: string, skipped: string[] = [], now = new Date()): Plan | null {
  NOW = now;
  const cur = OPTIONS.find((o) => o.key === id);
  const item = plan.items.find((x) => x.id === id);
  const f = i.focus.find((x) => PLAN_PILLAR[x] === item?.pillar);
  if (!cur || !item || !f) return null;
  const others = plan.items.filter((x) => x !== item);
  const room = i.minutes - others.reduce((s, x) => s + x.minutes, 0);
  const cap = Math.max(0, i.budget) - others.reduce((s, x) => s + (OPTIONS.find((o) => o.key === x.id)?.range?.[1] || 0), 0);
  const next = fitting(f, i, room, cap)
    .filter((o) => o !== cur && !skipped.includes(o.key))
    .sort((a, b) => Number(b.kind === cur.kind) - Number(a.kind === cur.kind))[0];
  if (!next) return null;
  const dur = Math.min(next.max, Math.max(next.min, item.minutes));
  return { ...plan, ...summarise(plan.items.map((x) => (x === item ? toItem(next, dur, i, f) : x))) };
}

export const describeTime = (m: number) =>
  TIME_CHIPS.find((c) => c.minutes === m)?.label ?? (m >= 60 ? `${Math.floor(m / 60)} hr${m >= 120 ? 's' : ''}${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);
/** Her time inside a sentence, where the tile's "Half day" would not read. */
export const timeInSentence = (m: number) => (m === 240 ? 'half a day' : describeTime(m));
export { money };
