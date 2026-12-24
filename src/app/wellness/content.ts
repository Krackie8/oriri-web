/** Pillars: Move (workouts), Meal, Me Time (podcasts, books, time for herself) and Meet. Stored keys never change. */
import { PILLAR_NAME } from './bestie/focus';

export type PillarKey = 'move' | 'meal' | 'meet_up' | 'mindset';

export const PILLARS: {
  key: PillarKey;
  name: string;
  covers: string;
  real: string;
  digital: string;
  inCity: string;
  withBestie: string;
  photo: string;
  alt: string;
}[] = [
  {
    key: 'move',
    name: PILLAR_NAME.move,
    covers: 'Workouts and classes',
    real: 'Studio class',
    digital: '20-minute flow at home',
    inCity: 'The reformer class in Al Quoz.',
    withBestie: 'A guided workout or stretch matched to your energy.',
    photo: '1717500252297-b09508db7ceb',
    alt: 'A calm, sunlit movement studio with equipment and a plant',
  },
  {
    key: 'meal',
    name: PILLAR_NAME.meal,
    covers: 'Healthy places and recipes',
    real: 'Wellness café brunch',
    digital: 'a 15-minute recipe from your fridge',
    inCity: 'The best healthy cafés and meal spots near you, picked for your budget.',
    withBestie: 'Simple recipes built from what you already have at home.',
    photo: '1501959915551-4e8d30928317',
    alt: 'A yoghurt and fruit bowl beside a cup of coffee',
  },
  {
    key: 'meet_up',
    name: PILLAR_NAME.meet_up,
    covers: 'Connection',
    real: 'Sunrise run club',
    digital: 'a circle of women who get it',
    inCity: 'Run clubs, coffee walks and classes with women near you.',
    withBestie: 'A small online circle, a nudge to reach out, and meet-ups in your area.',
    photo: '1542338332-76971ae8c292',
    alt: 'Two cups of coffee on a table, ready to share',
  },
  {
    key: 'mindset',
    name: PILLAR_NAME.mindset,
    covers: 'Podcasts, books and time for yourself',
    real: 'Tea for Two episode',
    digital: 'a podcast for your walk',
    inCity: 'Our Tea for Two conversations about life and growth, or a sauna, a massage or a spa visit.',
    withBestie: 'Episodes and shows we love, a journal line or breathwork to wind down.',
    photo: '1588338949261-659fc6fed20b',
    alt: 'A candle and a ceramic mug beside an open notebook',
  },
];

export const DUBAI_AREAS = [
  'Al Barsha',
  'Al Furjan',
  'Al Quoz',
  'Al Sufouh',
  'Al Wasl / City Walk',
  'Arabian Ranches',
  'Bluewaters',
  'Bur Dubai',
  'Business Bay',
  'DAMAC Hills',
  'Deira',
  'DIFC',
  'Discovery Gardens',
  'Downtown Dubai',
  'Dubai Creek Harbour',
  'Dubai Hills Estate',
  'Dubai Marina',
  'Dubai Silicon Oasis',
  'Dubai South',
  'Dubai Sports City',
  'Emirates Hills',
  'Jumeirah',
  'Jumeirah Beach Residence (JBR)',
  'Jumeirah Lake Towers (JLT)',
  'Jumeirah Village Circle (JVC)',
  'Jumeirah Village Triangle (JVT)',
  'Karama',
  'Meydan',
  'Mirdif',
  'Motor City',
  'Palm Jumeirah',
  'The Greens & The Views',
  'The Springs / Meadows / Lakes',
  'Town Square',
  'Umm Suqeim',
  'Somewhere else',
];

export const AGE_GROUPS = ['20s', '30s', '40s', '50s+'];

export const WORKOUTS = [
  'Pilates',
  'Reformer',
  'Yoga',
  'Hot yoga',
  'Strength',
  'HIIT',
  'Running',
  'Walking',
  'Barre',
  'Spin',
  'Boxing',
  'Swimming',
  'Padel',
  'Dance',
  'Hiking',
  'Still finding mine',
];

/** Waitlist profile: simple tags so besties can match on just one shared interest. */
export const MEAL_PREFS = ['Vegan', 'Vegetarian', 'High protein', 'Gluten-free', 'Dairy-free', 'Café hopping', 'Brunch', 'Home cooking', 'Eat everything'];
export const MINDSET_PREFS = ['Women in business', 'Self-development', 'Relationships', 'Health & body', 'Money', 'Faith & spirituality', 'Books', 'Podcasts'];

export const HEARD_FROM = ['Instagram', 'WhatsApp', 'Friend', 'Other'];
