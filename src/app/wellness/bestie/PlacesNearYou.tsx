/**
 * "Places near you" on a Member's plan card: up to three approved venues, nearest first, each a link to its map.
 * No prices, hours or ratings (DEC-026). When no venue is checked near her it says so and offers a map search.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, MapPin } from 'lucide-react';
import type { PlanItem } from './engine';
import { Sheet } from './Sheet';
import { HOW_BODY, HOW_LINK_LABEL, HOW_LINK_PATH, HOW_TITLE, NONE_LINE, PLACES_HEADING, SEARCH_LABEL } from './placesCopy';

const LINK = 'underline decoration-wb-soft/40 underline-offset-2 hover:text-wb-plum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum';

export function PlacesNearYou({ item, onTap }: { item: PlanItem; onTap: (placeId: string | null) => void }) {
  const [how, setHow] = useState(false);
  const places = item.places ?? [];
  return (
    <div className="mt-2.5">
      <p className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.14em] text-wb-taupe">
        <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} aria-hidden />
        {PLACES_HEADING}
        <button
          type="button"
          aria-label={HOW_TITLE}
          onClick={() => setHow(true)}
          className="-m-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-wb-plum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum"
        >
          <Info className="h-4 w-4" strokeWidth={1.6} aria-hidden />
        </button>
      </p>
      {places.length > 0 ? (
        <ul className="mt-1 space-y-1">
          {places.map((p) => (
            <li key={p.id} className="text-[14px] text-wb-soft">
              <a href={p.mapsUrl} target="_blank" rel="noopener noreferrer" onClick={() => onTap(p.id)} className={LINK}>
                {p.name}
                {p.area ? ` · ${p.area}` : ''} · {p.km} km
              </a>
            </li>
          ))}
        </ul>
      ) : (
        item.placeScope === 'none' && <p className="mt-1 text-[14px] text-wb-soft">{NONE_LINE}</p>
      )}
      {item.searchUrl && (
        <p className="mt-1 text-[14px]">
          <a href={item.searchUrl} target="_blank" rel="noopener noreferrer" onClick={() => onTap(null)} className={LINK + ' text-wb-plum'}>
            {SEARCH_LABEL}
          </a>
        </p>
      )}
      {how && (
        <Sheet onClose={() => setHow(false)} label={HOW_TITLE}>
          {() => (
            <div className="pb-2">
              <h2 className="font-wb-serif text-[20px] text-wb-ink">{HOW_TITLE}</h2>
              <ul className="mt-3 space-y-2 text-[15px] text-wb-soft">
                {HOW_BODY.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <Link to={HOW_LINK_PATH} className={'mt-4 inline-block text-[14px] text-wb-plum ' + LINK}>
                {HOW_LINK_LABEL}
              </Link>
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
