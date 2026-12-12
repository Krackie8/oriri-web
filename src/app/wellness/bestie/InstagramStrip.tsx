/** Three of our own Instagram posts and the one Follow button on the home page (DEC-057). */
import React from 'react';
import { Instagram } from 'lucide-react';
import { INSTAGRAM_URL, SITE_CONFIG } from '../analytics/config';
import { instagramClick } from '../analytics/track';
import { Eyebrow, Screen, btnClass, cx } from './kit';
import post01 from '../../../assets/instagram/post-01.jpg';
import post02 from '../../../assets/instagram/post-02.jpg';
import post03 from '../../../assets/instagram/post-03.jpg';

/** Copies we host ourselves, so nothing loads from Meta. To change a post, swap its image and its words. */
const POSTS = [
  { image: post01, words: 'Wellness shouldn’t feel like another job' },
  { image: post02, words: 'Your day, planned in two minutes' },
  { image: post03, words: 'A sound bath' },
];

export default function InstagramStrip() {
  return (
    <section id="instagram" className="pt-14">
      <Screen>
        <Eyebrow className="text-center">On Instagram</Eyebrow>
        <h2 className="mt-2 text-center text-[28px] leading-[1.1] text-wb-ink">A little wellness for your feed</h2>
        {/* Cards stay 200px wide so the words on the posts can be read; the row swipes on a phone and shows all three on a wide screen. */}
        <ul className="-mx-5 mt-5 flex snap-x scroll-px-5 gap-2.5 overflow-x-auto px-5 py-1 [scrollbar-width:none] md:justify-center md:overflow-visible">
          {POSTS.map((p) => (
            <li key={p.words} className="shrink-0 snap-start">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => instagramClick('home_strip_post')}
                className="wb-press wb-press--card block overflow-hidden rounded-[18px] bg-wb-stone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2 focus-visible:ring-offset-wb-paper"
              >
                <img src={p.image} alt={`${p.words}. See @${SITE_CONFIG.INSTAGRAM_HANDLE} on Instagram`} width={200} height={250} loading="lazy" decoding="async" className="h-[250px] w-[200px] object-cover" />
              </a>
            </li>
          ))}
        </ul>
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => instagramClick('home_strip_follow')}
          className={cx(btnClass('outline', 'lg'), 'mt-5 w-full')}
        >
          <Instagram className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden />
          Follow @{SITE_CONFIG.INSTAGRAM_HANDLE}
        </a>
      </Screen>
    </section>
  );
}
