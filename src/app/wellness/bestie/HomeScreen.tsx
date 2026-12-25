/** 1 · Homepage, check-in first: hero, why Bestie, how it works, Ren's note, her favourites, upcoming meetups, our Instagram, then a closing call to plan your day. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck, Check, ChevronDown, Clock, Share2, MapPin, Pin, Sparkles, Sprout } from 'lucide-react';
import * as wellnessApi from '../../utils/wellnessApi';
import type { WellnessGuide } from '../../utils/wellnessApi';
import { Card, Chip, Eyebrow, Photo, photoUrl, PillLink, Reveal, Screen, aboveTabBar, btnClass, cx } from './kit';
import { Sheet } from './Sheet';
import { PILLARS } from './picks';
import { PILLAR_NAME } from './focus';
import { links } from './config';
import type { PillarKey } from './picks';
import renPhoto from '../../../assets/ren.jpg';
import heroPhoto from '../../../assets/home-hero.jpg';
import { cardClick, ctaClick } from '../analytics/track';
import { countPlaceClick } from '../analytics/firstParty';
import { sourceLabel, withUtm } from '../analytics/utm';
import { checkEmail } from '../../utils/emailCheck';
import { InstagramLink } from '../components/ui';
import { REN_INSTAGRAM_URL, SITE_CONFIG } from '../analytics/config';
import { MEETUPS_PATH, eventSharePath } from './meetupLinks';
import { eventDateLabel, meetupSummaries, type MeetupSummary } from './meetupList';
import InstagramStrip from './InstagramStrip';
import PhoneShowcase from './PhoneShowcase';
import { placeMeta } from './placeView';
import { showStickyCta, stickyPlanBarClass } from './stickyCta';

export default function HomeScreen() {
  const sources = useEventSources();
  const upcoming = useMemo(() => (sources ? upcomingRows(sources) : null), [sources]);
  return (
    <>
      <Hero />
      <WhyBestie />
      <HowItWorks />
      <RenNote />
      <Directory sources={sources} />
      <Stepsisters rows={upcoming} />
      <InstagramStrip />
      <PlumBand />
      <StickyPlanBar />
    </>
  );
}

const PILLAR_PHOTO = Object.fromEntries(PILLARS.map((p) => [p.key, p.image])) as Record<PillarKey, string>;
const WALK_PHOTO = PILLARS.find((p) => p.key === 'meetup')!.picks.find((k) => k.title === 'Stepsisters sunset walk')!.image;


function Hero() {
  return (
    <section id="hero" className="mt-16">
      <Screen className="pt-4">
        {/* Short enough that the headline, line and button sit above the tab bar on a small phone (320 x 640, 375 x 667). */}
        <div className="h-[160px] min-[375px]:h-[200px] overflow-hidden rounded-[24px] bg-wb-stone">
          <img src={heroPhoto} alt="" fetchPriority="high" className="wb-settle h-full w-full object-cover object-[70%_50%]" />
        </div>
        <div className="wb-rise mt-5">
          <Eyebrow>Your wellness planner</Eyebrow>
          <h1 className="mt-2 text-[27px] leading-[1.12] text-wb-ink min-[390px]:text-[28px] min-[430px]:text-[30px]">With Bestie, there’s always time for wellness</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-wb-soft">Tell Bestie how you feel, how much time you have and your budget. She does the rest.</p>
          <Link to={withUtm('/plan/inputs')} onClick={() => ctaClick('Plan my day', 'hero')} className={cx(btnClass('plum', 'lg'), 'mt-6 w-full')}>
            Plan my day
          </Link>
          <p className="mt-3 text-center text-[14px] text-wb-soft">Free for early Members. No app, no card.</p>
          <a
            href="#guide"
            onClick={() => ctaClick('Browse favourites', 'hero')}
            className="mx-auto mt-1 block w-fit rounded-sm py-2.5 text-[15px] text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2 focus-visible:ring-offset-wb-paper"
          >
            Or browse Ren’s favourite places
          </a>
        </div>
      </Screen>
    </section>
  );
}

const ON_YOUR_OWN = ['Which class?', 'What’s for lunch?', 'When, though?', 'Maybe tomorrow…'];
const WITH_BESTIE = [
  { pillar: PILLAR_NAME.move, pick: 'Pilates' },
  { pillar: PILLAR_NAME.meal, pick: 'Matcha & oats' },
  { pillar: PILLAR_NAME.mindset, pick: 'Journal' },
  { pillar: PILLAR_NAME.meet_up, pick: 'Sunset walk' },
];
const WHY_POINTS = [
  { Icon: CalendarCheck, label: 'No more deciding' },
  { Icon: Clock, label: 'Fits the day you have' },
  { Icon: Sprout, label: 'Learns what works for you' },
];

/** The why, shown more than told: the questions she juggles on her own, next to the day Bestie plans for her. */
function WhyBestie() {
  return (
    <section id="why" className="pt-12">
      <Screen>
        <Eyebrow>Why Bestie</Eyebrow>
        <h2 className="mt-2 text-[26px] leading-[1.15] text-wb-ink">Wellness shouldn’t feel like another job</h2>
        <p className="mt-3 text-[16px] leading-relaxed text-wb-soft">You know what’s good for you. Fitting it into a full day is the hard part.</p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <div className="rounded-[18px] bg-wb-stone px-3.5 py-4">
            <p className="text-[12px] uppercase tracking-[0.14em] text-wb-soft">On your own</p>
            <ul className="mt-3 space-y-2.5">
              {ON_YOUR_OWN.map((q) => (
                <li key={q} className="font-wb-serif text-[16px] leading-snug text-wb-soft">
                  {q}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-[18px] border border-wb-plum bg-wb-shell px-3.5 py-4">
            <p className="text-[12px] uppercase tracking-[0.14em] text-wb-plum">With Bestie</p>
            <ul className="mt-3 space-y-2">
              {WITH_BESTIE.map((r) => (
                <li key={r.pillar} className="flex items-start gap-2">
                  <span aria-hidden className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-wb-plum">
                    <Check className="h-3 w-3 text-wb-shell" strokeWidth={2.5} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] uppercase leading-tight tracking-[0.12em] text-wb-soft">{r.pillar}</span>
                    <span className="block text-[15px] leading-snug text-wb-ink">{r.pick}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-5 text-[16px] leading-relaxed text-wb-soft">
          Tell Bestie how you feel, the time you have and what you’d like to spend. She plans a day you can actually do. Even 15 minutes counts.
        </p>

        <ul className="mt-5 grid grid-cols-3 gap-2">
          {WHY_POINTS.map(({ Icon, label }) => (
            <li key={label} className="flex flex-col items-center text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-wb-plum text-wb-plum">
                <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden />
              </span>
              <span className="mt-2 text-[14px] leading-snug text-wb-ink">{label}</span>
            </li>
          ))}
        </ul>
      </Screen>
    </section>
  );
}

/** A short note from Ren, so the page has a person behind it. */
function RenNote() {
  return (
    <section className="pt-12">
      <Screen>
        <Card className="flex items-start gap-3.5 p-[18px]">
          <img src={renPhoto} alt="Ren" width={52} height={52} loading="lazy" decoding="async" className="h-[52px] w-[52px] shrink-0 rounded-full object-cover" />
          <div className="min-w-0 flex-1">
            <p className="font-wb-serif text-[17px] leading-[1.4] text-wb-ink">I built Bestie to plan the day I wish someone had planned for me.</p>
            <p className="mt-2 text-[14px] leading-relaxed text-wb-soft">
              It started with Tea for Two, our podcast. Now Bestie fits real places and real people into your busy day. — Ren
            </p>
            <InstagramLink location="home_ren" account="ren" variant="text" className="mt-3 !text-[15px]" />
          </div>
        </Card>
      </Screen>
    </section>
  );
}

/** Entries from the admin Directory, grouped by pillar. */
type Place = WellnessGuide & { builtIn?: boolean; internal?: string };
type PillarName = 'Move' | 'Meal' | 'Mindset' | 'Meetup';
const PILLAR_INFO: Record<PillarName, { key: PillarKey; title: string; covers: string }> = {
  Move: { key: 'move', title: PILLAR_NAME.move, covers: 'Studios & classes I go to' },
  Meal: { key: 'meal', title: PILLAR_NAME.meal, covers: 'Cafés & restaurants worth the trip' },
  Mindset: { key: 'mindset', title: PILLAR_NAME.mindset, covers: 'Podcasts, books & time for yourself' },
  Meetup: { key: 'meetup', title: PILLAR_NAME.meet_up, covers: 'Activities, organisers & our community' },
};
const PILLAR_ORDER: PillarName[] = ['Move', 'Meal', 'Mindset', 'Meetup'];

/** Always listed: Ren's own podcast and community. */
const BUILT_IN: Partial<Record<PillarName, Place[]>> = {
  Mindset: [{ id: 'tea-for-two', title: 'Tea for Two', category: 'Mindset', area: 'Podcast · Renee & Amanda', note: 'Our podcast: honest conversations about building a life in the UAE, growth and wellness.', internal: '/podcast', builtIn: true }],
  Meetup: [{ id: 'stepsisters', title: 'Stepsisters', category: 'Meetup', area: 'Our community', note: 'Meetups by ORIRI for women: walks, coffee, classes together. Come alone, leave with friends.', internal: MEETUPS_PATH, builtIn: true }],
};

/** Sample places, shown only with ?demo=1 so Ren can preview the layout before adding real ones. */
const DEMO: Place[] = [
  { id: 'demo-1', note: "Small classes and the instructors actually correct your form. Go for the 7am.", title: 'Sample Reformer Studio', category: 'Move', area: 'Al Quoz', link: 'https://example.com', pinned: true },
  { id: 'demo-2', note: "Friendly and finishes with coffee. Perfect if you're new to running.", title: 'Sample Run Club', category: 'Move', area: 'Kite Beach', instagram: '@example' },
  { id: 'demo-3', note: "The best iced matcha in Dubai, and quiet enough to work from.", title: 'Sample Matcha Café', category: 'Meal', area: 'Jumeirah', link: 'https://example.com' },
  { id: 'demo-4', note: "Build-your-own bowls that keep me full all afternoon.", title: 'Sample Salad Bar', category: 'Meal', area: 'DIFC' },
  { id: 'demo-5', note: "Tiny habits, big change. Read one chapter a day.", title: 'Sample Book: Atomic Habits', category: 'Mindset', area: 'Book', link: 'https://example.com' },
  { id: 'demo-6', note: "Sunrise flow on the beach, then breakfast together. Come alone, leave with friends.", title: 'Sample Sunrise Yoga Meet-up', category: 'Meetup', area: 'Organiser · monthly', instagram: '@example' },
];
const showDemo = () => {
  try {
    return new URLSearchParams(window.location.search).has('demo');
  } catch {
    return false;
  }
};

const PLACES_CACHE = 'wb_places_v1';

/**
 * Ren's places from the admin Directory. Shows the last good list straight away (saved on this
 * device), retries a failed load a few times, and refreshes when the visitor comes back to the tab,
 * so a flaky mobile connection never makes the directory look empty.
 */
function usePlaces(): { places: Place[] | null; failed: boolean; retry: () => void } {
  const withDemo = (list: Place[]) => (showDemo() ? [...DEMO, ...list] : list);
  const [places, setPlaces] = useState<Place[] | null>(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(PLACES_CACHE) || 'null');
      return Array.isArray(cached) ? withDemo(cached) : null;
    } catch {
      return null;
    }
  });
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);

  // First visit (nothing saved on the device yet): show the copy saved on
  // oriri.me straight away, then swap in the live list when it arrives.
  useEffect(() => {
    if (places) return;
    let live = true;
    wellnessApi.getGuidesSnapshot().then((snap) => {
      if (live && snap) setPlaces((p) => p ?? withDemo(wellnessApi.sortGuides(snap).filter((g) => !g.hidden)));
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    const load = async () => {
      for (let attempt = 0; attempt < 3 && live; attempt++) {
        const res = await wellnessApi.getGuides();
        if (!live) return;
        if (res.ok && res.data) {
          const real = wellnessApi.sortGuides(res.data).filter((g) => !g.hidden);
          setPlaces(withDemo(real));
          setFailed(false);
          try {
            localStorage.setItem(PLACES_CACHE, JSON.stringify(real));
          } catch {
            /* private mode */
          }
          return;
        }
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
      const snap = live ? await wellnessApi.getGuidesSnapshot() : null;
      if (!live) return;
      if (snap) {
        setPlaces(withDemo(wellnessApi.sortGuides(snap).filter((g) => !g.hidden)));
        setFailed(false);
        return;
      }
      if (live) {
        setFailed(true);
        setPlaces((p) => p ?? withDemo([]));
      }
    };
    load();
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [nonce]);

  return { places, failed, retry: () => setNonce((n) => n + 1) };
}

const BOX: Record<PillarKey, 'move' | 'meal' | 'mindset' | 'meetups'> = { move: 'move', meal: 'meal', mindset: 'mindset', meetup: 'meetups' };

/** True on a mouse/trackpad device, where the note shows on hover. */
const canHover = () => {
  try {
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  } catch {
    return false;
  }
};

const visitLabel = (pillar: PillarKey) => (pillar === 'mindset' ? 'Listen' : 'Join');

/**
 * One name in a pillar list. Names never link off the site (Khairul, 12-02): tapping one shows Ren's
 * "why I like it" note in a popup with Close. Desktop also shows the note on hover.
 * Only an on-site entry (e.g. Stepsisters) links, to its page here, and its popup keeps that button.
 */
function PlaceRow({ place, pillar }: { place: Place; pillar: PillarKey }) {
  const [hover, setHover] = useState(false);
  const [sheet, setSheet] = useState(false);
  const meta = placeMeta(place);
  const note = (place.note || '').trim();
  const track = () => {
    if (!place.internal) countPlaceClick(place.title);
    cardClick(BOX[pillar], place.title);
  };
  const openSheet = () => {
    track();
    setSheet(true);
  };
  const onTap = (e: React.MouseEvent) => {
    if (note && !canHover()) {
      e.preventDefault();
      openSheet();
      return;
    }
    track();
  };
  const inner = (
    <>
      {place.pinned && <Pin aria-label="Top pick" className="h-3.5 w-3.5 shrink-0 text-wb-plum" strokeWidth={1.8} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-wb-serif text-[18px] leading-snug text-wb-ink">{place.title}</span>
        {meta && <span className="block truncate text-[14px] text-wb-taupe">{meta}</span>}
      </span>
      {place.internal ? (
        <ArrowUpRight className="h-5 w-5 shrink-0 text-wb-taupe" strokeWidth={1.5} />
      ) : (
        note && <ChevronDown className="h-5 w-5 shrink-0 -rotate-90 text-wb-taupe" strokeWidth={1.5} />
      )}
    </>
  );
  const cls = 'flex w-full items-center gap-3 rounded-[18px] px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum';
  const tipId = `note-${place.id}`;
  const a11y = note ? { 'aria-describedby': tipId } : {};

  const visit = (extra = '') =>
    place.internal ? (
      <Link to={withUtm(place.internal)} onClick={track} className={extra}>
        {visitLabel(pillar)} <ArrowUpRight className="h-4 w-4" strokeWidth={1.6} />
      </Link>
    ) : null;

  return (
    <li className={cx('relative rounded-[18px] border border-wb-sand bg-wb-shell', (note || place.internal) && 'wb-press wb-press--card hover:z-10 hover:border-[#B9A995]')} onMouseEnter={() => note && canHover() && setHover(true)} onMouseLeave={() => setHover(false)}>
      {place.internal ? (
        <Link to={withUtm(place.internal)} onClick={onTap} onFocus={() => note && canHover() && setHover(true)} onBlur={() => setHover(false)} className={cls} {...a11y}>
          {inner}
        </Link>
      ) : note ? (
        <button type="button" onClick={openSheet} onFocus={() => canHover() && setHover(true)} onBlur={() => setHover(false)} className={cls} {...a11y}>
          {inner}
        </button>
      ) : (
        <div className={cls}>{inner}</div>
      )}

      {note && (
        <div
          id={tipId}
          role="tooltip"
          className={cx(
            'pointer-events-none absolute inset-x-0 top-full z-20 mt-1 rounded-[14px] border border-wb-sand bg-wb-shell px-4 py-3 text-[14px] leading-relaxed text-wb-soft transition-opacity duration-150',
            hover ? 'opacity-100' : 'sr-only opacity-0',
          )}
        >
          <span className="block text-[12px] uppercase tracking-[0.14em] text-wb-taupe">Why I like it</span>
          {note}
        </div>
      )}

      {sheet && (
        <Sheet onClose={() => setSheet(false)} label={place.title}>
          {(close) => (
            <>
              <p className="font-wb-serif text-[22px] leading-tight text-wb-ink">{place.title}</p>
              {meta && <p className="mt-1 text-[14px] text-wb-taupe">{meta}</p>}
              <Eyebrow className="mt-4">Why I like it</Eyebrow>
              <p className="mt-1 text-[16px] leading-relaxed text-wb-soft">{note}</p>
              <div className="mt-6 flex gap-3">
                {visit(cx(btnClass('plum', 'md'), 'flex-1'))}
                <button type="button" onClick={close} className={cx(btnClass('outline', 'md'), !place.internal && 'flex-1')}>
                  Close
                </button>
              </div>
            </>
          )}
        </Sheet>
      )}
    </li>
  );
}

/**
 * Compact directory: four pillar icons on one seamless band, and the
 * names for the chosen pillar. Free, and short, so Bestie is a quick scroll away.
 */
function Directory({ sources }: { sources: EventSources | null }) {
  const { places, failed, retry } = usePlaces();
  const [pillar, setPillar] = useState<PillarName>('Move');
  const info = PILLAR_INFO[pillar];

  // Meet lists every admin event instead of the Stepsisters row, which stays only when there are none.
  const today = wellnessApi.toDateKey(new Date());
  const meetups = sources ? meetupSummaries(sources.moments, sources.events, today) : null;
  const hasMeetups = !!meetups && meetups.upcoming.length + meetups.past.length > 0;
  const list: Place[] = [
    ...(places || []).filter((p) => (p.category === pillar || (pillar === 'Meetup' && p.category === 'Meet up'))),
    ...(pillar === 'Meetup' && hasMeetups ? [] : BUILT_IN[pillar] || []),
  ];
  const pick = (n: PillarName) => setPillar(n);

  return (
    <section id="guide" className="scroll-mt-20 pt-10">
      <Screen>
        <h2 className="text-[22px] leading-[1.2] text-wb-ink">Ren’s favourites</h2>
        <p className="mt-1 text-[14px] leading-relaxed text-wb-soft">Bestie fits places like these into your day. Tap a name to see why I love it.</p>

        <div role="tablist" aria-label="Pillar" className="-mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 py-1 [scrollbar-width:none]">
          {PILLAR_ORDER.map((n) => (
            <Chip key={n} role="tab" selected={pillar === n} onClick={() => pick(n)} className="shrink-0">
              {PILLAR_INFO[n].title}
            </Chip>
          ))}
        </div>

        <div key={pillar} className="wb-fade mt-3" role="tabpanel">
          <Photo src={PILLAR_PHOTO[info.key]} w={800} h={450} className="aspect-[16/9] w-full rounded-[18px]" />
          <p className="mt-3 text-[14px] text-wb-soft">{info.covers}</p>
          {places === null ? (
            <div className="space-y-2 py-3" aria-hidden>
              {[0, 1].map((i) => (
                <div key={i} className="h-[60px] animate-pulse rounded-[18px] bg-wb-stone motion-reduce:animate-none" />
              ))}
            </div>
          ) : list.length ? (
            <ul className="mt-3 space-y-2">
              {list.map((p) => (
                <PlaceRow key={p.id} place={p} pillar={info.key} />
              ))}
            </ul>
          ) : pillar === 'Meetup' && hasMeetups ? null : (
            failed ? (
            <p className="py-4 text-[15px] text-wb-soft">
              Couldn’t load my favourites.{' '}
              <button type="button" onClick={retry} className="rounded-sm text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum">
                Try again
              </button>
            </p>
          ) : (
            <p className="py-4 text-[15px] text-wb-soft">My favourites are coming soon.</p>
          )
          )}
          {pillar === 'Meetup' && hasMeetups && <MeetupList upcoming={meetups!.upcoming} past={meetups!.past} today={today} />}
        </div>
        <PillLink to="/plan/inputs" className="mt-6 w-full" onClick={() => ctaClick('Plan my day', 'guide')}>
          Plan my day
        </PillLink>
      </Screen>
    </section>
  );
}

const STEPS = [
  { title: 'Check in', body: 'Share your energy, the time you have and your budget.' },
  { title: 'Get your plan', body: 'Pick what you want today: Move, Meal, Me Time or Meet. Bestie finds what fits.' },
  { title: 'Tap & Track', body: 'Tick what you’ve done. Bestie learns what works for you, so tomorrow fits better.' },
];

function HowItWorks() {
  return (
    <>
      <Screen className="pt-14">
        <Eyebrow className="text-center">How it works</Eyebrow>
        <h2 className="mt-2 text-center text-[28px] leading-[1.1] text-wb-ink">Check in. Get your day. Tick it off.</h2>
        <ol className="mt-5 space-y-2.5">
          {STEPS.map((st, n) => (
            <Card as="li" key={st.title} className="flex items-start gap-3 px-4 py-3.5">
              <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-wb-plum font-wb-serif text-[16px] text-wb-plum">{n + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-medium text-wb-ink">{st.title}</span>
                <span className="mt-0.5 block text-[14px] leading-relaxed text-wb-soft">{st.body}</span>
              </span>
            </Card>
          ))}
        </ol>
      </Screen>
      <PhoneShowcase />
      <Screen>
        <PillLink to="/plan/inputs" className="mt-8 w-full" onClick={() => ctaClick('Plan my day', 'how')}>
          Plan my day
        </PillLink>
      </Screen>
    </>
  );
}

/** Stepsisters: upcoming walks and events, always shown so /#stepsisters has somewhere to land (events load async). */
function Stepsisters({ rows }: { rows: EventRow[] | null }) {
  const hasRows = !!rows && rows.length > 0;
  const { hash, search } = useLocation();
  const loaded = rows !== null;
  const moved = useRef(false);
  // /#stepsisters: the page's one scroll fires before the events and Directory settle and push this section down, so
  // land on it again once they have. Not for ?event= (that row scrolls itself), and not once she has scrolled.
  const wantsScroll = hash === '#stepsisters' && !new URLSearchParams(search).has('event');
  useEffect(() => {
    if (!wantsScroll) return;
    moved.current = false;
    const stop = () => {
      moved.current = true;
    };
    const evs = ['wheel', 'touchmove', 'keydown', 'mousedown'] as const;
    evs.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, stop));
  }, [wantsScroll]);
  useEffect(() => {
    if (!wantsScroll || !loaded) return;
    const land = () => {
      if (!moved.current) document.getElementById('stepsisters')?.scrollIntoView({ block: 'start' });
    };
    const ts = [setTimeout(land, 200), setTimeout(land, 900)];
    return () => ts.forEach(clearTimeout);
  }, [wantsScroll, loaded]);
  return (
    <section id="stepsisters" className="scroll-mt-24">
      <Screen className="pt-14">
        <Eyebrow className="text-center">{PILLAR_NAME.meet_up}</Eyebrow>
        <h2 className="mt-2 text-center text-[28px] leading-[1.1] text-wb-ink">Come say hi</h2>
        <p className="mt-3 text-center text-[16px] leading-relaxed text-wb-soft">Stepsisters walks and events. Come alone, leave with friends.</p>
        <Photo src={WALK_PHOTO} w={800} h={450} className="mt-5 aspect-[16/9] w-full rounded-[18px]" />
        {hasRows && (
          <Card className="mt-5 px-4 py-1">
            <ul className="divide-y divide-wb-sand">
              {rows!.map((r) => (
                <EventItem key={r.id} row={r} />
              ))}
            </ul>
          </Card>
        )}
        <p className="mt-4 text-center text-[14px] text-wb-taupe">
          New dates go up on{' '}
          <a href={REN_INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="text-wb-plum underline underline-offset-4">
            @{SITE_CONFIG.REN_INSTAGRAM_HANDLE}
          </a>
          .
        </p>
      </Screen>
    </section>
  );
}

/**
 * A bar pinned above the tab bar (it shows wherever the tab bar does) once the hero has scrolled away, until the closing band
 * (which has its own button) comes into view. No IntersectionObserver, no bar.
 */
function StickyPlanBar() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const hero = document.getElementById('hero');
    const band = document.getElementById('plan-band');
    if (!hero || !band || typeof IntersectionObserver === 'undefined') return;
    const seen = { heroVisible: true, bandVisible: false };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === hero) seen.heroVisible = e.isIntersecting;
        else if (e.target === band) seen.bandVisible = e.isIntersecting || e.boundingClientRect.top < 0;
      }
      setShow(showStickyCta(seen));
    });
    io.observe(hero);
    io.observe(band);
    return () => io.disconnect();
  }, []);
  return (
    // Sits just above the tab bar (see aboveTabBar). z-30 sits under the tab bar (z-40) and the cookie banner (z-50).
    <div
      aria-hidden={!show}
      className={cx(
        aboveTabBar,
        'pointer-events-none fixed inset-x-0 z-30 transition-[opacity,translate] duration-300 ease-(--wb-ease-out) motion-reduce:translate-y-0 motion-reduce:transition-opacity',
        show ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0',
      )}
    >
      <div className={stickyPlanBarClass(show)}>
        <PillLink to="/plan/inputs" className="w-full" tabIndex={show ? undefined : -1} onClick={() => ctaClick('Plan my day', 'sticky')}>
          Plan my day
        </PillLink>
      </div>
    </div>
  );
}

function PlumBand() {
  return (
    <section id="plan-band" className="relative mt-12 overflow-hidden bg-wb-plum py-14 text-wb-paper">
      <img src={photoUrl(PILLAR_PHOTO.meetup, 800, 600)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      <div aria-hidden className="absolute inset-0 bg-wb-plum/85" />
      <Screen className="relative">
        <Sparkles className="mx-auto h-6 w-6 text-wb-stone" strokeWidth={1.4} />
        <h2 className="mt-3 text-center text-[30px] leading-[1.1] text-wb-shell">
          Ready when
          <br />
          you are
        </h2>
        <p className="mt-4 text-center text-[16px] leading-relaxed text-wb-shell">Check in in two minutes and see your day straight away. No card, no app download.</p>
        <PillLink to="/plan/inputs" tone="ivory" className="mt-8 w-full" onClick={() => ctaClick('Plan my day', 'band')}>
          Plan my day
        </PillLink>
      </Screen>
    </section>
  );
}

type EventRow = { id: string; date: string; title: string; meta: string; tag: string; url: string; time?: string; location?: string; description?: string; image?: string };

const PAST_SHOWN = 6;

/** Every admin event in the Meet tab: upcoming ones open in the meetups section to book; past ones are a record. */
function MeetupList({ upcoming, past, today }: { upcoming: MeetupSummary[]; past: MeetupSummary[]; today: string }) {
  const [shown, setShown] = useState(PAST_SHOWN);
  return (
    <div className="mt-4">
      {upcoming.length > 0 && (
        <>
          <Eyebrow>Coming up</Eyebrow>
          <ul className="mt-2 space-y-2">
            {upcoming.map((m) => (
              <li key={m.id} className="wb-press wb-press--card rounded-[18px] border border-wb-sand bg-wb-shell hover:border-[#B9A995]">
                <Link
                  to={withUtm(eventSharePath(m.id))}
                  onClick={() => cardClick('meetups', m.title)}
                  className="flex w-full items-start gap-3 rounded-[18px] px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum"
                >
                  <MeetupText m={m} today={today} />
                  <ArrowUpRight className="mt-1 h-5 w-5 shrink-0 text-wb-taupe" strokeWidth={1.5} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {past.length > 0 && (
        <>
          <Eyebrow className={upcoming.length ? 'mt-5' : ''}>Past</Eyebrow>
          <ul className="mt-2 space-y-2">
            {past.slice(0, shown).map((m) => (
              <li key={m.id} className="flex rounded-[18px] border border-wb-sand bg-wb-shell px-4 py-3.5">
                <MeetupText m={m} today={today} />
              </li>
            ))}
          </ul>
          {past.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + PAST_SHOWN)} className="mt-3 rounded-sm text-[14px] text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum">
              Show more
            </button>
          )}
        </>
      )}
    </div>
  );
}

function MeetupText({ m, today }: { m: MeetupSummary; today: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[14px] text-wb-taupe">
        {eventDateLabel(m.date, today)} · {m.tag}
      </span>
      <span className="mt-0.5 block font-wb-serif text-[18px] leading-snug text-wb-ink">{m.title}</span>
      {m.description && <span className="mt-1 line-clamp-2 block text-[14px] leading-relaxed text-wb-soft">{m.description}</span>}
    </span>
  );
}

type EventSources = { moments: wellnessApi.StepsistersMoment[]; events: wellnessApi.WellnessEvent[] };

/** Everything in the admin calendar, loaded once for Home (the meetups section and the Meet tab). */
function useEventSources(): EventSources | null {
  const [sources, setSources] = useState<EventSources | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([wellnessApi.getMoments(), wellnessApi.getEvents()])
      .then(([m, e]) => live && setSources({ moments: m.data || [], events: e.data || [] }))
      .catch(() => live && setSources({ moments: [], events: [] }));
    return () => {
      live = false;
    };
  }, []);
  return sources;
}

/** Upcoming Stepsisters meetups (by ORIRI) and wellness events, from the admin calendar. */
function upcomingRows({ moments: momentData, events: eventData }: EventSources): EventRow[] {
  const today = wellnessApi.toDateKey(new Date());
  const fmtTime = (t?: string) =>
    t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : '';
  const moments: EventRow[] = momentData
    .filter((x) => x.type !== 'recap' && x.date && x.date >= today)
    .map((x) => ({ id: `m-${x.id}`, date: x.date!, title: x.title, meta: [fmtTime(x.startTime), x.location].filter(Boolean).join(' · '), tag: 'Stepsisters · Free', url: x.link || '', time: fmtTime(x.startTime), location: x.location, description: x.description, image: x.photos?.[0] }));
  const events: EventRow[] = eventData
    .filter((x) => x.date >= today)
    .map((x) => ({ id: `e-${x.id}`, date: x.date, title: x.title, meta: [fmtTime(x.startTime), x.location].filter(Boolean).join(' · '), tag: x.partner || x.category || 'Wellness event', url: x.link || '', time: fmtTime(x.startTime), location: x.location, description: x.description, image: x.image }));
  return [...moments, ...events].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
}

/** Share link for one event; opening it scrolls to the event with its details open. */
const eventShareUrl = (id: string) => location.origin + eventSharePath(id);
const linkedEventId = () => {
  try {
    return new URLSearchParams(location.search).get('event') || '';
  } catch {
    return '';
  }
};

function EventItem({ row }: { row: EventRow }) {
  const deepLinked = linkedEventId() === row.id;
  const [open, setOpen] = useState(deepLinked);
  const [copied, setCopied] = useState(false);
  const itemRef = React.useRef<HTMLLIElement>(null);
  const d = new Date(`${row.date}T00:00`);
  useEffect(() => {
    if (deepLinked) setTimeout(() => itemRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [deepLinked]);
  const toggle = () => {
    if (!open) cardClick('meetups', row.title);
    setOpen((o) => !o);
  };
  const share = async () => {
    const url = eventShareUrl(row.id);
    const when = `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}${row.time ? `, ${row.time}` : ''}`;
    ctaClick(`Share: ${row.title}`, 'meetups');
    try {
      if (navigator.share) {
        await navigator.share({ title: row.title, text: `${row.title} · ${when}${row.location ? ` · ${row.location}` : ''}. Book your spot on ORIRI:`, url });
        return;
      }
    } catch {
      return; // share sheet closed
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copy this link', url);
    }
  };
  const btn = 'wb-press inline-flex h-11 items-center gap-1.5 rounded-full border border-wb-plum px-4 text-[14px] font-medium text-wb-plum hover:bg-wb-stone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum';
  const eyebrow = 'text-[12px] uppercase leading-tight tracking-[0.14em] text-wb-soft';
  return (
    <li ref={itemRef} className="scroll-mt-24 py-4">
      <div className="flex items-center gap-3.5">
        <span className="flex w-[54px] shrink-0 flex-col items-center rounded-[14px] bg-wb-stone py-2 text-center">
          <span className={eyebrow}>{d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
          <span className="font-wb-serif text-[22px] leading-[1.15] text-wb-plum">{d.getDate()}</span>
          <span className={eyebrow}>{d.toLocaleDateString('en-GB', { month: 'short' })}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] text-wb-taupe">{row.tag}</span>
          <span className="block truncate font-wb-serif text-[18px] leading-snug text-wb-ink">{row.title}</span>
          {row.meta && (
            <span className="mt-0.5 flex items-center gap-1 truncate text-[14px] text-wb-soft">
              <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
              <span className="truncate">{row.meta}</span>
            </span>
          )}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={toggle} aria-expanded={open} className={btn}>
          {open ? 'Hide details' : 'See details'}
          <ChevronDown className={cx('h-4 w-4 transition-transform duration-200 ease-(--wb-ease-out) motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.8} />
        </button>
        <button type="button" onClick={share} className={btn}>
          <Share2 className="h-4 w-4" strokeWidth={1.8} />
          {copied ? 'Link copied' : 'Share'}
        </button>
      </div>
      {open && (
        <Reveal>
          <div className="mt-3 rounded-[14px] bg-wb-stone px-5 py-5 text-left">
            {row.image && <img src={row.image} alt="" loading="lazy" className="mb-4 aspect-[4/3] w-full rounded-[14px] object-cover" />}
            <p className="text-[15px] font-medium text-wb-ink">
              {d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
              {row.time ? ` · ${row.time}` : ''}
            </p>
            {row.location && (
              <a
                href={links.maps(row.location)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => countPlaceClick(`meetup-map:${row.title}`)}
                className="mt-1 inline-flex items-center gap-1 rounded-sm text-[15px] text-wb-soft underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum"
              >
                <MapPin className="h-4 w-4 shrink-0" strokeWidth={1.6} />
                {row.location} · Get directions
              </a>
            )}
            {row.description && <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-wb-soft">{row.description.trim().replace(/\n{3,}/g, "\n\n")}</p>}
            <BookingForm row={row} />
          </div>
        </Reveal>
      )}
    </li>
  );
}

function BookingForm({ row }: { row: EventRow }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [guests, setGuests] = useState(1);
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const [again, setAgain] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) return setError('Please add your name.');
    const chk = checkEmail(email);
    if (!chk.ok) return setError(chk.error || 'Please check your email address.');
    setState('sending');
    const res = await wellnessApi.bookEvent({ ref: row.id, name: name.trim(), email: chk.email, phone: phone.trim(), guests, wb_source: sourceLabel() });
    if (!res.ok || !res.data) {
      setState('idle');
      return setError(res.error || 'Something went wrong. Please try again.');
    }
    ctaClick(`Booked: ${row.title}`, 'meetups');
    setLink(res.data.link);
    setAgain(res.data.alreadyBooked);
    setState('done');
  }

  if (state === 'done') {
    const isWhatsApp = /whatsapp|wa\.me/.test(link);
    return (
      <div role="status" className="wb-arrive mt-5 rounded-[18px] border border-wb-sand bg-wb-shell px-4 py-4">
        <p className="font-wb-serif text-[20px] text-wb-plum">{again ? "You're already on the list" : "You're booked!"}</p>
        <p className="mt-1 text-[15px] leading-relaxed text-wb-soft">We'll be in touch with the details before the day. Tell a friend with the Share button.</p>
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className={cx(btnClass('plum', 'md'), 'mt-3')}>
            {isWhatsApp ? 'Join the WhatsApp group' : 'Event page'}
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.8} />
          </a>
        )}
      </div>
    );
  }

  const field = 'w-full rounded-[16px] border border-wb-tile bg-wb-shell px-3.5 py-3 text-[16px] text-wb-ink placeholder:text-wb-taupe outline-none transition-colors duration-200 focus:border-wb-plum focus-visible:ring-2 focus-visible:ring-wb-plum';
  return (
    <form onSubmit={submit} className="mt-5 space-y-2.5 border-t border-wb-sand pt-5" noValidate>
      <Eyebrow>Book your spot</Eyebrow>
      <input className={field} placeholder="Your name" aria-label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      <input className={field} placeholder="Email" aria-label="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={field} placeholder="WhatsApp number (optional)" aria-label="WhatsApp number (optional)" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <label className="flex items-center justify-between gap-3 text-[15px] text-wb-soft">
        Spots
        <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className="rounded-[16px] border border-wb-tile bg-wb-shell px-3 py-2 text-[16px] text-wb-ink outline-none focus-visible:ring-2 focus-visible:ring-wb-plum">
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? 'Just me' : `${n} people`}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert" className="wb-arrive text-[14px] text-[#A2453B]">{error}</p>}
      <button type="submit" disabled={state === 'sending'} className={cx(btnClass('plum', 'lg'), 'w-full')}>
        {state === 'sending' ? 'Booking…' : 'Book my spot'}
      </button>
    </form>
  );
}
