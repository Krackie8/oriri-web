/**
 * The Ren Edit: ORIRI Originals (coming soon) + Ren's affiliate picks.
 * Dubai shops Amazon.ae, KL shops Shopee. Picks live in ../shop/catalog.ts.
 * Buy buttons open the store in a new tab and are counted for Admin › Traffic.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from '../bestie/kit';
import { countShopClick } from '../analytics/firstParty';
import { CITIES, FEATURED_ID, PICKS, SHELVES, type CityKey, type ShopPick } from '../shop/catalog';

const DISPLAY: React.CSSProperties = { fontFamily: 'var(--font-wb-serif)', fontWeight: 400, textTransform: 'none', letterSpacing: 0 };
const SERIF: React.CSSProperties = { fontFamily: 'var(--font-wb-serif)', fontWeight: 400, textTransform: 'none', letterSpacing: 0 };
const CITY_KEY = 'wb_shop_city';
const label = 'text-[12px] uppercase tracking-[0.14em]';

function startCity(): CityKey {
  try {
    const q = new URLSearchParams(location.search).get('city');
    if (q === 'kl' || q === 'dubai') return q;
    const saved = localStorage.getItem(CITY_KEY);
    if (saved === 'kl' || saved === 'dubai') return saved;
    if (/Kuala_Lumpur|Kuching/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '')) return 'kl';
  } catch {
    /* storage blocked */
  }
  return 'dubai';
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function ShopPage() {
  const [city, setCityState] = useState<CityKey>(startCity);
  const setCity = (c: CityKey) => {
    setCityState(c);
    try {
      localStorage.setItem(CITY_KEY, c);
    } catch {
      /* ignore */
    }
  };
  useEffect(() => {
    document.title = 'The Ren Edit · ORIRI';
  }, []);

  const picks = useMemo(() => PICKS.filter((p) => p.links[city]), [city]);
  const featured = FEATURED_ID[city] ? picks.find((p) => p.id === FEATURED_ID[city]) : undefined;
  const c = CITIES[city];

  return (
    <div className="pb-6">
      {/* Hero */}
      <section className="mt-16 overflow-hidden bg-wb-sand">
        <div className="mx-auto max-w-[430px] px-5 pb-10 pt-9">
          <div className="text-center">
            <p className={cx(label, 'text-wb-plum')}>The ORIRI Shop</p>
            <h1 className="mt-3 whitespace-nowrap text-[clamp(40px,12vw,52px)] leading-[0.95] text-wb-ink" style={SERIF}>
              The Ren Edit
            </h1>
            <p className="mt-4 whitespace-nowrap text-[clamp(13px,4vw,16px)] text-wb-plum">
              The things I actually tried, loved, re-bought.
            </p>
          </div>
          <div className="mt-6 grid gap-2.5">
            {[
              ['ORIRI Originals', () => scrollToId('originals')],
              ['Shop my Dubai edit', () => (setCity('dubai'), scrollToId('picks'))],
              ['Shop my KL edit', () => (setCity('kl'), scrollToId('picks'))],
            ].map(([t, go]) => (
              <button
                key={t as string}
                type="button"
                onClick={go as () => void}
                className="wb-press rounded-full bg-wb-shell py-[14px] text-[20px] text-wb-ink hover:bg-wb-plum hover:text-wb-shell focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum"
                style={DISPLAY}
              >
                {t as string}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ORIRI Originals */}
      <section id="originals" className="scroll-mt-16 bg-wb-stone">
        <div className="mx-auto max-w-[430px] px-5 py-12">
          <span className={cx(label, 'text-wb-soft')}>Made by Ren</span>
          <h2 className="mt-1 text-[32px] leading-tight text-wb-plum" style={DISPLAY}>
            ORIRI Originals
          </h2>
          <div className="mt-5 flex flex-col items-center gap-1.5 border border-wb-sand bg-wb-paper px-5 py-11 text-center">
            <span className={cx(label, 'text-wb-soft')}>Coming soon</span>
            <p className="whitespace-nowrap text-[21px] text-wb-plum" style={DISPLAY}>
              Something I'm making for you.
            </p>
          </div>
        </div>
      </section>

      {/* Ren's Picks */}
      <div id="picks" className="mx-auto max-w-[430px] scroll-mt-16 px-5 pb-4 pt-12 text-center">
        <h2 className="text-[38px] leading-tight text-wb-plum" style={DISPLAY}>
          Ren's Picks
        </h2>
        <p className="mt-1 text-[15px] text-wb-soft">Choose your city to shop my favourites.</p>
      </div>
      <nav aria-label="Choose your city" className="sticky top-16 z-30 border-b border-wb-sand bg-wb-paper/95 backdrop-blur">
        <div className="mx-auto grid max-w-[430px] grid-cols-2 px-5 py-3">
          {(Object.keys(CITIES) as CityKey[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={city === k}
              onClick={() => setCity(k)}
              className={cx(
                'wb-press flex flex-col items-center gap-0.5 rounded-[20px] border border-wb-plum py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2',
                city === k ? 'bg-wb-plum text-wb-shell' : 'text-wb-plum',
              )}
            >
              <span className="text-[20px] leading-tight" style={DISPLAY}>
                {CITIES[k].label}
              </span>
            </button>
          ))}
        </div>
      </nav>

      <div key={city} className="wb-fade mx-auto max-w-[430px] px-5">
        {featured && <Featured pick={featured} city={city} />}

        {picks.length === 0 ? (
          <div className="mt-10 flex flex-col items-center gap-1.5 border border-wb-sand px-5 py-11 text-center">
            <span className={cx(label, 'text-wb-soft')}>{c.label} edit</span>
            <p className="text-[21px] text-wb-plum" style={DISPLAY}>
              My first picks land here this week.
            </p>
          </div>
        ) : (
          SHELVES.map((s) => {
            const items = picks.filter((p) => p.shelf === s.key && p.id !== featured?.id);
            if (!items.length) return null;
            return (
              <Shelf key={s.key} title={s.title} sub={s.sub} cover={s.cover}>
                {items.map((p) => (
                  <PickCard key={p.id} pick={p} city={city} />
                ))}
              </Shelf>
            );
          })
        )}

        <aside className="mt-12 flex flex-col items-center gap-4 bg-wb-stone px-6 py-7 text-center">
          <img src="/shop/ren-note.jpg" alt="Ren" className="h-24 w-24 rounded-full object-cover" />
          <p className="text-[20px] leading-snug text-wb-plum" style={DISPLAY}>
            "I only add things I've used for at least a month. If it's here, it earned its spot in my routine."
          </p>
          <span className={cx(label, 'text-wb-soft')}>Ren, founder of ORIRI</span>
        </aside>
      </div>
    </div>
  );
}

/** A swipeable row. Phones swipe; laptops get arrow buttons. */
function Shelf({ title, sub, cover, children }: { title: string; sub: string; cover: string; children: React.ReactNode }) {
  const rail = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = () => {
    const el = rail.current;
    if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  };
  useEffect(update, [children]);
  const move = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.8, behavior: 'smooth' });
  const arrow =
    'hidden h-9 w-9 items-center justify-center rounded-full border border-wb-plum/40 wb-press text-wb-plum hover:bg-wb-plum hover:text-wb-shell disabled:pointer-events-none disabled:opacity-30 [@media(hover:hover)]:flex';
  return (
    <section className="mt-11">
      <div className="flex items-center gap-4">
        <img src={cover} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[22px] leading-tight" style={SERIF}>
            {title}
          </h3>
          <p className="mt-0.5 text-[14px] text-wb-soft">{sub}</p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" aria-label="Scroll left" className={arrow} disabled={edge.start} onClick={() => move(-1)}>
            <ChevronLeft className="h-4 w-4" strokeWidth={1.8} />
          </button>
          <button type="button" aria-label="Scroll right" className={arrow} disabled={edge.end} onClick={() => move(1)}>
            <ChevronRight className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
      </div>
      <div
        ref={rail}
        onScroll={update}
        className="mt-4 grid snap-x snap-mandatory auto-cols-[62%] grid-flow-col gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </section>
  );
}

function BuyLink({ pick, city, className, children }: { pick: ShopPick; city: CityKey; className: string; children: React.ReactNode }) {
  const link = pick.links[city]!;
  return (
    <a href={link.url} target="_blank" rel="sponsored noopener noreferrer" onClick={() => countShopClick(city, pick.id)} className={className}>
      {children}
      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
    </a>
  );
}

const price = (pick: ShopPick, city: CityKey) => {
  const p = pick.links[city]?.price;
  return p ? `${CITIES[city].currency} ${p}` : '';
};

function PickCard({ pick, city }: { pick: ShopPick; city: CityKey }) {
  return (
    <article className="group flex min-w-0 snap-start flex-col gap-2.5">
      <div className="relative aspect-[4/5] overflow-hidden bg-wb-stone">
        {pick.image ? (
          <img src={pick.image} alt={pick.name} loading="lazy" decoding="async" className="h-full w-full object-contain p-3 mix-blend-multiply transition-[scale] duration-500 ease-(--wb-ease-out) group-hover:scale-[1.03] motion-reduce:transition-none" />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-5 text-center text-[20px] leading-tight text-wb-plum" style={SERIF}>
            {pick.name}
          </div>
        )}
        {pick.tag && <span className="absolute left-2.5 top-2.5 bg-wb-paper px-2.5 py-1 text-[12px] uppercase tracking-[0.14em] text-wb-plum">{pick.tag}</span>}
      </div>
      <h4 className="text-[14px] font-medium">{pick.name}</h4>
      <p className="text-[15px] leading-snug text-wb-soft" style={DISPLAY}>
        "{pick.why}"
      </p>
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="text-[14px] tabular-nums">{price(pick, city)}</span>
        <BuyLink
          pick={pick}
          city={city}
          className="inline-flex items-center gap-1.5 wb-press relative rounded-full border border-wb-plum px-3.5 py-2 text-[14px] font-medium text-wb-plum before:absolute before:-inset-1 before:content-[''] hover:bg-wb-plum hover:text-wb-shell focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2"
        >
          Shop
        </BuyLink>
      </div>
    </article>
  );
}

function Featured({ pick, city }: { pick: ShopPick; city: CityKey }) {
  return (
    <section className="mt-10">
      <span className={cx(label, 'text-wb-soft')}>Ren's pick</span>
      <h2 className="mt-1 whitespace-nowrap text-[28px] leading-tight text-wb-plum" style={DISPLAY}>
        This week's obsession
      </h2>
      <article className="mt-4 bg-wb-stone">
        <div className="bg-wb-stone"><img src={pick.image} alt={pick.name} className="mx-auto aspect-[4/3] w-full object-contain p-4 mix-blend-multiply" /></div>
        <div className="flex flex-col gap-3 p-6">
          {price(pick, city) && <span className={cx(label, 'text-wb-soft')}>{price(pick, city)}</span>}
          <h3 className="text-[30px] leading-tight" style={SERIF}>
            {pick.name}
          </h3>
          <p className="text-[19px] text-wb-plum" style={DISPLAY}>
            "{pick.why}"
          </p>
          <BuyLink
            pick={pick}
            city={city}
            className="inline-flex items-center gap-2 self-start wb-press rounded-full bg-wb-plum px-5 py-3 text-[14px] font-medium text-wb-shell hover:bg-wb-plum/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2"
          >
            Shop now
          </BuyLink>
        </div>
      </article>
    </section>
  );
}
