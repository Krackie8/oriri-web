/** Her Showcase (12-19): her latest six Journal photos. Choosing her own six comes with game step 2. */
import { useEffect, useState } from 'react';
import { functionClient } from '../functionClient';
import { cx } from '../bestie/kit';
import { showcasePhotos } from './profileCardView';

const CORNER = ['rounded-tl-[18px]', '', 'rounded-tr-[18px]', 'rounded-bl-[18px]', '', 'rounded-br-[18px]'];

export function Showcase({ className }: { className?: string }) {
  const [photos, setPhotos] = useState<ReturnType<typeof showcasePhotos> | null>(null);
  useEffect(() => {
    let live = true;
    functionClient.bestie.journal().then((r) => {
      if (live) setPhotos(r.ok && r.data.outcome === 'entries' ? showcasePhotos(r.data.entries) : []);
    });
    return () => {
      live = false;
    };
  }, []);
  if (photos === null) return null; // never a jump: the section appears once, filled or empty
  return (
    <section className={className} aria-labelledby="wb-showcase">
      <div className="flex items-baseline justify-between">
        <h2 id="wb-showcase" className="text-[22px] text-wb-ink">
          Showcase
        </h2>
        {photos.length > 0 && <span className="text-[13px] text-wb-taupe">From your Journal</span>}
      </div>
      {photos.length === 0 ? (
        <div className="mt-3 rounded-[18px] border border-dashed border-wb-tile px-5 py-6 text-center">
          <p className="text-[15px] text-wb-ink">Your photos will live here</p>
          <p className="mt-1 text-[14px] leading-relaxed text-wb-taupe">Add a photo when you tick something off. Your latest six show here.</p>
        </div>
      ) : (
        <ul className="wb-fade mt-3 grid grid-cols-3 gap-1.5">
          {photos.map((p, i) => (
            <li key={p.id} className={cx('overflow-hidden bg-wb-stone', photos.length === 6 && CORNER[i], photos.length < 6 && 'rounded-[12px]')}>
              <img
                src={p.url}
                alt={p.title}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full object-cover transition-transform duration-300 ease-[cubic-bezier(.23,1,.32,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-[1.03]"
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
