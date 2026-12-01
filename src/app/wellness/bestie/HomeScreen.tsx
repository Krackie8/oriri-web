/** 1 · Homepage, check-in first: hero, Ren's note, how it works, her favourites, upcoming meetups, then a closing call to plan your day. */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, Share2, MapPin, Pin, Sparkles } from 'lucide-react';
import * as wellnessApi from '../../utils/wellnessApi';
import type { WellnessGuide } from '../../utils/wellnessApi';
import { Eyebrow, Photo, photoUrl, PillarIcon, PillLink, Screen, btnClass, cx } from './kit';
import { PILLARS } from './picks';
import type { PillarKey } from './picks';
import renPhoto from '../../../assets/ren.jpg';
import { cardClick, ctaClick } from '../analytics/track';
import { countPlaceClick } from '../analytics/firstParty';
import { sourceLabel, withUtm } from '../analytics/utm';
import { checkEmail } from '../../utils/emailCheck';
import { InstagramLink, unsplash } from '../components/ui';
import PhoneShowcase from './PhoneShowcase';
import { placeMeta } from './placeView';
import { showStickyCta } from './stickyCta';

export default function HomeScreen() {
  const upcoming = useUpcoming();
  return (
    <>
      <Hero />
      <RenNote />
      <HowItWorks />
      <Directory />
      <UpcomingMeetups rows={upcoming} />
      <PlumBand />
      <StickyPlanBar />
    </>
  );
}

const PILLAR_PHOTO = Object.fromEntries(PILLARS.map((p) => [p.key, p.image])) as Record<PillarKey, string>;
const WALK_PHOTO = PILLARS.find((p) => p.key === 'meetup')!.picks.find((k) => k.title === 'Stepsisters sunset walk')!.image;

const HERO_PHOTO = unsplash('1747239685045-fcbcf98985db', 1200, 1500);

function Hero() {
  return (
    <section id="hero" className="relative mt-16 overflow-hidden bg-wb-ink">
      <img src={HERO_PHOTO} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover object-center" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/10" />
      <Screen className="relative flex min-h-[74svh] flex-col justify-end pb-12 pt-32">
        <div className="wb-rise">
          <p className="text-[14px] font-medium uppercase tracking-[0.18em] text-white/80">Wellness Bestie by ORIRI</p>
          <h1 className="mt-4 text-[28px] leading-[1.1] text-white min-[390px]:text-[31px]">
            <span className="block">Your day,</span>
            <span className="block">planned in 2 minutes</span>
          </h1>
          <p className="mt-3 text-[17px] leading-relaxed text-white/90">Tell Bestie your energy, time and budget. Get a Move, Meal, Mindset and Meet up that fit.</p>
          <Link
            to={withUtm('/plan/inputs')}
            onClick={() => ctaClick('Plan my day, free', 'hero')}
            className={cx(btnClass('plum', 'lg'), 'mt-8 w-full !text-white focus-visible:!ring-white focus-visible:!ring-offset-wb-ink')}
          >
            Plan my day, free
          </Link>
          <p className="mt-3 text-center text-[14px] text-white/80">Free to join. No app, no card.</p>
          <a
            href="#guide"
            onClick={() => ctaClick('Browse favourites', 'hero')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-wb-ink mx-auto mt-4 block w-fit rounded-sm text-[15px] text-white/90 underline underline-offset-4"
          >
            Or browse Ren’s favourite places
          </a>
        </div>
      </Screen>
    </section>
  );
}

/** A short note from Ren, so the page has a person behind it. */
function RenNote() {
  return (
    <section className="bg-wb-shell py-10">
      <Screen>
        <div className="flex items-start gap-4">
          <img src={renPhoto} alt="Ren" width={72} height={72} loading="lazy" decoding="async" className="h-[72px] w-[72px] shrink-0 rounded-full object-cover" />
          <div className="min-w-0 flex-1">
            <p className="text-[22px] leading-snug text-wb-plum" style={{ fontFamily: 'var(--font-wb-hand)' }}>
              I built Bestie to plan the day I wish someone had planned for me.
            </p>
            <p className="mt-2 text-[15px] leading-relaxed text-wb-soft">
              It started with Tea for Two, our podcast. Now Bestie fits real places and real people into your busy day. — Ren
            </p>
            <InstagramLink location="home_ren" variant="text" className="mt-3" />
          </div>
        </div>
      </Screen>
    </section>
  );
}

/** Entries from the admin Directory, grouped by pillar. */
type Place = WellnessGuide & { builtIn?: boolean; internal?: string };
type PillarName = 'Move' | 'Meal' | 'Mindset' | 'Meetup';
const PILLAR_INFO: Record<PillarName, { key: PillarKey; title: string; covers: string }> = {
  Move: { key: 'move', title: 'Move', covers: 'Studios & classes I go to' },
  Meal: { key: 'meal', title: 'Meal', covers: 'Cafés & restaurants worth the trip' },
  Mindset: { key: 'mindset', title: 'Mindset', covers: 'Podcasts & books that shift things' },
  Meetup: { key: 'meetup', title: 'Meet up', covers: 'Activities, organisers & our community' },
};
const PILLAR_ORDER: PillarName[] = ['Move', 'Meal', 'Mindset', 'Meetup'];

/** Always listed: Ren's own podcast and community. */
const BUILT_IN: Partial<Record<PillarName, Place[]>> = {
  Mindset: [{ id: 'tea-for-two', title: 'Tea for Two', category: 'Mindset', area: 'Podcast · Renee & Amanda', note: 'Our podcast: honest conversations about building a life in the UAE, growth and wellness.', internal: '/podcast', builtIn: true }],
  Meetup: [{ id: 'stepsisters', title: 'Stepsisters', category: 'Meetup', area: 'Our community · free', note: 'Free meetups by ORIRI for women in Dubai: walks, coffee, classes together. Come alone, leave with friends.', internal: '/bestie#stepsisters', builtIn: true }],
};

/** Sample places, shown only with ?demo=1 so Ren can preview the layout before adding real ones. */
const DEMO: Place[] = [
  { id: 'demo-1', note: "Small classes and the instructors actually correct your form. Go for the 7am.", title: 'Sample Reformer Studio', category: 'Move', area: 'Al Quoz', link: 'https://example.com', pinned: true },
  { id: 'demo-2', note: "Friendly and finishes with coffee. Perfect if you're new to running.", title: 'Sample Run Club', category: 'Move', area: 'Kite Beach', instagram: '@example' },
  { id: 'demo-3', note: "The best iced matcha in Dubai, and quiet enough to work from.", title: 'Sample Matcha Café', category: 'Meal', area: 'Jumeirah', link: 'https://example.com' },
  { id: 'demo-4', note: "Build-your-own bowls that keep me full all afternoon.", title: 'Sample Salad Bar', category: 'Meal', area: 'DIFC' },
  { id: 'demo-5', note: "Tiny habits, big change. Read one chapter a day.", title: 'Sample Book: Atomic Habits', category: 'Mindset', area: 'Book', link: 'https://example.com' },
  { id: 'demo-6', note: "Sunrise flow on the beach, then breakfast together. Come alone, leave with friends.", title: 'Sample Sunrise Yoga Meetup', category: 'Meetup', area: 'Organiser · monthly', instagram: '@example' },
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

const withHttp = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);
const igUrl = (v: string) => (/instagram\.com/i.test(v) ? withHttp(v) : `https://www.instagram.com/${v.replace(/^@/, '')}/`);
const mapUrl = (place: Place) =>
  place.maps ? withHttp(place.maps) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.title} ${place.area || ''} Dubai`)}`;
const BOX: Record<PillarKey, 'move' | 'meal' | 'mindset' | 'meetups'> = { move: 'move', meal: 'meal', mindset: 'mindset', meetup: 'meetups' };

/**
 * Where a name goes when tapped. Places (Move, Meal, Meetup) open Google Maps only,
 * never the business's own website or Instagram, so visitors stay with ORIRI (Ren's rule).
 * Mindset entries are episodes to listen to, not places, so they keep their link.
 */
const isMap = (pillar: PillarKey) => pillar !== 'mindset';
const placeHref = (place: Place, pillar: PillarKey) =>
  isMap(pillar) ? mapUrl(place) : place.link ? withHttp(place.link) : place.instagram ? igUrl(place.instagram) : place.maps ? mapUrl(place) : '';

/** True on a mouse/trackpad device, where the note shows on hover. */
const canHover = () => {
  try {
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  } catch {
    return false;
  }
};

const visitLabel = (place: Place, pillar: PillarKey) =>
  place.internal ? (pillar === 'mindset' ? 'Listen' : 'Join') : isMap(pillar) ? 'Open in Maps' : place.link ? 'Listen' : place.instagram ? 'Open Instagram' : 'Open map';

/**
 * One name in a pillar list. Desktop: hover shows Ren's "why I like it" note, click opens the place.
 * Phone: tap shows the note in a popup with a button to open the place (no note = straight through).
 */
function PlaceRow({ place, pillar }: { place: Place; pillar: PillarKey }) {
  const [hover, setHover] = useState(false);
  const [sheet, setSheet] = useState(false);
  const meta = placeMeta(place);
  const note = (place.note || '').trim();
  const href = place.internal ? '' : placeHref(place, pillar);
  const track = () => {
    if (!place.internal) countPlaceClick(place.title);
    cardClick(BOX[pillar], place.title);
  };
  const onTap = (e: React.MouseEvent) => {
    if (note && !canHover()) {
      e.preventDefault();
      setSheet(true);
      return;
    }
    track();
  };
  const inner = (
    <>
      {place.pinned && <Pin aria-label="Top pick" className="h-3.5 w-3.5 shrink-0 text-wb-gold" strokeWidth={1.8} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-medium text-wb-ink">{place.title}</span>
        {meta && <span className="block truncate text-[14px] text-wb-taupe">{meta}</span>}
      </span>
      {!place.internal && isMap(pillar) ? (
        <MapPin aria-label="Opens in Maps" className="h-5 w-5 shrink-0 text-wb-taupe" strokeWidth={1.5} />
      ) : (
        <ArrowUpRight className="h-5 w-5 shrink-0 text-wb-taupe" strokeWidth={1.5} />
      )}
    </>
  );
  const cls = 'flex w-full items-center gap-3 py-3 text-left';
  const tipId = `note-${place.id}`;
  const a11y = note ? { 'aria-describedby': tipId } : {};

  const visit = (extra = '') =>
    place.internal ? (
      <Link to={withUtm(place.internal)} onClick={track} className={extra}>
        {visitLabel(place, pillar)} <ArrowUpRight className="h-4 w-4" strokeWidth={1.6} />
      </Link>
    ) : href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={track} className={extra}>
        {visitLabel(place, pillar)} <ArrowUpRight className="h-4 w-4" strokeWidth={1.6} />
      </a>
    ) : null;

  return (
    <li className="relative" onMouseEnter={() => note && canHover() && setHover(true)} onMouseLeave={() => setHover(false)}>
      {place.internal ? (
        <Link to={withUtm(place.internal)} onClick={onTap} onFocus={() => note && canHover() && setHover(true)} onBlur={() => setHover(false)} className={cls} {...a11y}>
          {inner}
        </Link>
      ) : href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" onClick={onTap} onFocus={() => note && canHover() && setHover(true)} onBlur={() => setHover(false)} className={cls} {...a11y}>
          {inner}
        </a>
      ) : (
        <button type="button" onClick={() => note && setSheet(true)} className={cls} {...a11y}>
          {inner}
        </button>
      )}

      {note && (
        <div
          id={tipId}
          role="tooltip"
          className={cx(
            'pointer-events-none absolute inset-x-0 top-full z-20 -mt-1 rounded-[12px] bg-wb-ink px-4 py-3 text-[14px] leading-relaxed text-white shadow-[0_12px_30px_-12px_rgba(43,37,34,0.6)] transition-opacity duration-150',
            hover ? 'opacity-100' : 'sr-only opacity-0',
          )}
        >
          <span className="block text-[13px] uppercase tracking-[0.14em] text-white/60">Why I like it</span>
          {note}
        </div>
      )}

      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={() => setSheet(false)} role="dialog" aria-modal="true" aria-label={place.title}>
          <div className="wb-rise mx-auto w-full max-w-[430px] rounded-t-[20px] bg-wb-shell px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-6" onClick={(e) => e.stopPropagation()}>
            <p className="font-wb-serif text-[22px] font-medium uppercase leading-tight text-wb-ink">{place.title}</p>
            {meta && <p className="mt-1 text-[14px] text-wb-taupe">{meta}</p>}
            <p className="mt-4 text-[13px] uppercase tracking-[0.14em] text-wb-taupe">Why I like it</p>
            <p className="mt-1 text-[16px] leading-relaxed text-wb-soft">{note}</p>
            <div className="mt-6 flex gap-3">
              {visit('inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-wb-plum text-[14px] font-medium uppercase tracking-[0.1em] text-white')}
              <button type="button" onClick={() => setSheet(false)} className="h-12 rounded-full border border-wb-plum/40 px-5 text-[14px] uppercase tracking-[0.1em] text-wb-plum">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * Compact directory: four pillar icons on one seamless band, and the
 * names for the chosen pillar. Free, and short, so Bestie is a quick scroll away.
 */
function Directory() {
  const { places, failed, retry } = usePlaces();
  const [pillar, setPillar] = useState<PillarName>('Move');
  const info = PILLAR_INFO[pillar];

  const list: Place[] = [
    ...(places || []).filter((p) => (p.category === pillar || (pillar === 'Meetup' && p.category === 'Meet up'))),
    ...(BUILT_IN[pillar] || []),
  ];
  const pick = (n: PillarName) => setPillar(n);

  return (
    <section id="guide" className="scroll-mt-20 bg-wb-stone py-10">
      <Screen>
        <p className="text-center text-[14px] font-medium uppercase tracking-[0.18em] text-wb-taupe">Ren’s favourites</p>
        <p className="mt-1 text-center text-[14px] text-wb-soft">Bestie fits places like these into your day. Tap a name to see why I love it.</p>

        <div role="tablist" aria-label="Pillar" className="mt-4 grid grid-cols-4 gap-2">
          {PILLAR_ORDER.map((n) => {
            const on = pillar === n;
            return (
              <button key={n} type="button" role="tab" aria-selected={on} onClick={() => pick(n)} className="flex flex-col items-center gap-2">
                <span
                  className={cx(
                    'flex h-16 w-16 items-center justify-center rounded-full transition-colors',
                    on ? 'bg-wb-plum text-white' : 'bg-wb-shell text-wb-plum hover:bg-[#EAE5DF]',
                  )}
                >
                  <PillarIcon pillar={PILLAR_INFO[n].key} className="h-6 w-6" />
                </span>
                <span className={cx('text-[14px] font-medium uppercase tracking-[0.08em]', on ? 'text-wb-ink' : 'text-wb-taupe')}>{PILLAR_INFO[n].title}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 rounded-[14px] bg-wb-shell px-5 pt-4" role="tabpanel">
          <Photo src={PILLAR_PHOTO[info.key]} w={800} h={450} className="mt-4 aspect-[16/9] w-full rounded-[12px]" />
          <p className="mt-4 text-[14px] text-wb-taupe">
            {info.covers}
          </p>
          {places === null ? (
            <div className="space-y-2 py-3" aria-hidden>
              {[0, 1].map((i) => (
                <div key={i} className="h-11 animate-pulse rounded-[10px] bg-wb-stone" />
              ))}
            </div>
          ) : list.length ? (
            <ul className="divide-y divide-wb-sand/70">
              {list.map((p) => (
                <PlaceRow key={p.id} place={p} pillar={info.key} />
              ))}
            </ul>
          ) : (
            failed ? (
            <p className="py-4 text-[15px] text-wb-soft">
              Couldn't load my favourites.{' '}
              <button type="button" onClick={retry} className="text-wb-plum underline underline-offset-4">
                Try again
              </button>
            </p>
          ) : (
            <p className="py-4 text-[15px] text-wb-soft">My favourites are coming soon.</p>
          )
          )}
          <div className="pb-2" />
        </div>
        <PillLink to="/plan/inputs" className="mt-6 w-full" onClick={() => ctaClick('Plan my day, free', 'guide')}>
          Plan my day, free
        </PillLink>
      </Screen>
    </section>
  );
}

/** Inside Meet up: upcoming Stepsisters meetups and events from the admin calendar. */
export function MeetupEvents() {
  return <EventList rows={useUpcoming()} />;
}

function EventList({ rows }: { rows: EventRow[] | null }) {
  if (!rows || !rows.length) return <div className="pb-2" />;
  return (
    <div className="border-t border-wb-sand/70 pb-2 pt-4">
      <p className="text-[14px] font-medium uppercase tracking-[0.16em] text-wb-taupe">Coming up</p>
      <ul className="divide-y divide-wb-sand/70">
        {rows.map((r) => (
          <EventItem key={r.id} row={r} />
        ))}
      </ul>
    </div>
  );
}

const STEPS = [
  { title: 'Check in', body: 'Share your energy, the time you have and your budget.' },
  { title: 'Get your plan', body: 'Move, Meal, Mindset and Meet up picks that fit your day.' },
  { title: 'Tap & Track', body: 'Tick what you’ve done. Bestie learns what works for you, so tomorrow fits better.' },
];

function HowItWorks() {
  return (
    <>
      <Screen className="pt-14">
        <Eyebrow className="text-center">How it works</Eyebrow>
        <h2 className="mt-2 text-center text-[28px] leading-[1.1] text-wb-ink">Check in. Get your day. Tick it off.</h2>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {PILLARS.map((p) => (
            <div key={p.key} className="relative aspect-square overflow-hidden rounded-[16px]">
              <Photo src={p.image} w={400} h={400} className="absolute inset-0 h-full w-full" />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              <span className="absolute bottom-3 left-3 font-wb-serif text-[16px] uppercase text-white">{p.key === 'meetup' ? 'Meet up' : p.name}</span>
            </div>
          ))}
        </div>
        <ol className="mt-6 space-y-3">
          {STEPS.map((st, n) => (
            <li key={st.title} className="flex items-start gap-4 rounded-[14px] bg-wb-stone px-5 py-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wb-shell font-wb-serif text-[18px] font-medium text-wb-plum">{n + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-wb-serif text-[18px] font-medium uppercase tracking-[0.02em] text-wb-ink">{st.title}</span>
                <span className="mt-1 block text-[15px] leading-relaxed text-wb-soft">{st.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </Screen>
      <PhoneShowcase />
      <Screen>
        <PillLink to="/plan/inputs" className="mt-8 w-full" onClick={() => ctaClick('Plan my day, free', 'how')}>
          Plan my day, free
        </PillLink>
      </Screen>
    </>
  );
}

/** Upcoming Stepsisters walks and events. Renders nothing when there are none. */
function UpcomingMeetups({ rows }: { rows: EventRow[] | null }) {
  if (!rows || !rows.length) return null;
  return (
    <Screen className="pt-14">
      <Eyebrow className="text-center">Meet up</Eyebrow>
      <h2 className="mt-2 text-center text-[28px] leading-[1.1] text-wb-ink">Come say hi</h2>
      <p className="mt-3 text-center text-[16px] leading-relaxed text-wb-soft">Stepsisters walks and events, free to join.</p>
      <Photo src={WALK_PHOTO} w={800} h={450} className="mt-5 aspect-[16/9] w-full rounded-[16px]" />
      <div className="mt-6 rounded-[14px] bg-wb-shell px-5 py-2">
        <ul className="divide-y divide-wb-sand/70">
          {rows.map((r) => (
            <EventItem key={r.id} row={r} />
          ))}
        </ul>
      </div>
    </Screen>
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
    // 65px = the tab bar (h-16 plus its 1px top border), plus the phone's bottom safe area. z-30 sits under the tab bar (z-40) and the cookie banner (z-50).
    <div
      aria-hidden={!show}
      className={cx(
        'pointer-events-none fixed inset-x-0 bottom-[calc(65px+env(safe-area-inset-bottom))] z-30 transition-[opacity,transform] duration-300 motion-reduce:translate-y-0 motion-reduce:transition-opacity',
        show ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0',
      )}
    >
      <div className={cx('mx-auto w-full max-w-[430px] border-t border-wb-sand bg-wb-paper/95 px-3 py-2.5', show ? 'pointer-events-auto' : 'pointer-events-none')}>
        <PillLink to="/plan/inputs" className="w-full" tabIndex={show ? undefined : -1} onClick={() => ctaClick('Plan my day, free', 'sticky')}>
          Plan my day, free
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
        <Sparkles className="mx-auto h-6 w-6 text-[#E9D9C8]" strokeWidth={1.4} />
        <h2 className="mt-3 text-center text-[30px] leading-[1.1] text-white">
          Free,
          <br />
          every day
        </h2>
        <p className="mt-4 text-center text-[16px] leading-relaxed text-white/90">Check in in two minutes and see your day straight away. No card, no app download.</p>
        <PillLink to="/plan/inputs" tone="ivory" className="mt-8 w-full" onClick={() => ctaClick('Plan my day, free', 'band')}>
          Plan my day, free
        </PillLink>
      </Screen>
    </section>
  );
}

type EventRow = { id: string; date: string; title: string; meta: string; tag: string; url: string; time?: string; location?: string; description?: string; image?: string };

/** Upcoming Stepsisters meetups (by ORIRI) and wellness events, from the admin calendar. */
function useUpcoming(): EventRow[] | null {
  const [rows, setRows] = useState<EventRow[] | null>(null);
  useEffect(() => {
    let live = true;
    const today = wellnessApi.toDateKey(new Date());
    Promise.all([wellnessApi.getMoments(), wellnessApi.getEvents()]).then(([m, e]) => {
      if (!live) return;
      const fmtTime = (t?: string) =>
        t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : '';
      const moments: EventRow[] = (m.data || [])
        .filter((x) => x.type !== 'recap' && x.date && x.date >= today)
        .map((x) => ({ id: `m-${x.id}`, date: x.date!, title: x.title, meta: [fmtTime(x.startTime), x.location].filter(Boolean).join(' · '), tag: 'Stepsisters · Free', url: x.link || '', time: fmtTime(x.startTime), location: x.location, description: x.description, image: x.photos?.[0] }));
      const events: EventRow[] = (e.data || [])
        .filter((x) => x.date >= today)
        .map((x) => ({ id: `e-${x.id}`, date: x.date, title: x.title, meta: [fmtTime(x.startTime), x.location].filter(Boolean).join(' · '), tag: x.partner || x.category || 'Wellness event', url: x.link || '', time: fmtTime(x.startTime), location: x.location, description: x.description, image: x.image }));
      setRows([...moments, ...events].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4));
    });
    return () => {
      live = false;
    };
  }, []);
  return rows;
}

/** Share link for one event; opening it scrolls to the event with its details open. */
const eventShareUrl = (id: string) => `${location.origin}/bestie?event=${encodeURIComponent(id)}#stepsisters`;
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
  const btn = 'inline-flex items-center gap-1.5 rounded-full border border-wb-plum px-4 py-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-wb-plum hover:bg-wb-plum hover:text-white';
  return (
    <li ref={itemRef} className="scroll-mt-24 py-3">
      <div className="flex items-center gap-3.5">
        <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-[14px] border border-wb-gold/60 bg-wb-shell">
          <span className="text-[14px] uppercase text-wb-taupe">{d.toLocaleDateString('en-GB', { month: 'short' })}</span>
          <span className="font-wb-serif text-[20px] leading-none text-wb-plum">{d.getDate()}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] text-wb-taupe">{row.tag}</span>
          <span className="block truncate text-[16px] font-medium text-wb-ink">{row.title}</span>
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
          <ChevronDown className={cx('h-4 w-4 transition-transform', open && 'rotate-180')} strokeWidth={1.8} />
        </button>
        <button type="button" onClick={share} className={btn}>
          <Share2 className="h-4 w-4" strokeWidth={1.8} />
          {copied ? 'Link copied' : 'Share'}
        </button>
      </div>
      {open && (
        <div className="mt-3 rounded-[14px] bg-wb-stone px-5 py-5 text-left">
          {row.image && <img src={row.image} alt="" loading="lazy" className="mb-4 aspect-[4/3] w-full rounded-[10px] object-cover" />}
          <p className="text-[15px] font-medium text-wb-ink">
            {d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            {row.time ? ` · ${row.time}` : ''}
          </p>
          {row.location && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${row.location}, Dubai`)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => countPlaceClick(`meetup-map:${row.title}`)}
              className="mt-1 inline-flex items-center gap-1 text-[15px] text-wb-soft underline underline-offset-2"
            >
              <MapPin className="h-4 w-4 shrink-0" strokeWidth={1.6} />
              {row.location} · Open in Maps
            </a>
          )}
          {row.description && <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-wb-soft">{row.description.trim().replace(/\n{3,}/g, "\n\n")}</p>}
          <BookingForm row={row} />
        </div>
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
      <div className="mt-5 rounded-[12px] bg-wb-shell px-4 py-4">
        <p className="font-wb-serif text-[20px] text-wb-plum">{again ? "You're already on the list" : "You're booked!"}</p>
        <p className="mt-1 text-[15px] leading-relaxed text-wb-soft">We'll be in touch with the details before the day. Tell a friend with the Share button.</p>
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-wb-plum px-5 py-3 text-[13px] font-semibold uppercase tracking-[0.12em] text-white">
            {isWhatsApp ? 'Join the WhatsApp group' : 'Event page'}
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.8} />
          </a>
        )}
      </div>
    );
  }

  const field = 'w-full rounded-[10px] border border-wb-sand bg-wb-shell px-3.5 py-3 text-[16px] text-wb-ink placeholder:text-wb-taupe/70 focus:border-wb-plum focus:outline-none';
  return (
    <form onSubmit={submit} className="mt-5 space-y-2.5 border-t border-wb-sand/70 pt-5" noValidate>
      <p className="text-[14px] font-medium uppercase tracking-[0.16em] text-wb-taupe">Book your spot</p>
      <input className={field} placeholder="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      <input className={field} placeholder="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={field} placeholder="WhatsApp number (optional)" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <label className="flex items-center justify-between gap-3 text-[15px] text-wb-soft">
        Spots
        <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className="rounded-[10px] border border-wb-sand bg-wb-shell px-3 py-2 text-[16px] text-wb-ink">
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? 'Just me' : `${n} people`}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="text-[14px] text-[#A2453B]">{error}</p>}
      <button type="submit" disabled={state === 'sending'} className="w-full rounded-full bg-wb-plum px-5 py-3.5 text-[13px] font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-60">
        {state === 'sending' ? 'Booking…' : 'Book my spot'}
      </button>
    </form>
  );
}
