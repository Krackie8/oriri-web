/**
 * Bestie tab: your profile + the Stepsisters community. Joining is free (#82: no sample
 * profiles and no promises of features that aren't built).
 */
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { JOIN_PATH } from '../join/redirect';
import { Eyebrow, JoinLink, Screen } from '../bestie/kit';
import { MeetupEvents } from '../bestie/HomeScreen';
import { useAuth } from '../../hooks/useAuth';
import { ctaClick } from '../analytics/track';
import { INSTAGRAM_URL } from '../analytics/config';

function displayName(user: any): string {
  const m = user?.user_metadata || {};
  return m.name || m.full_name || (user?.email ? String(user.email).split('@')[0] : 'You');
}

function YourProfile({ onJoin }: { onJoin: (mode: 'login') => void }) {
  const { user, isLoggedIn } = useAuth();
  if (!isLoggedIn) {
    return (
      <div className="rounded-[18px] bg-wb-stone p-6 text-center">
        <p className="text-[12px] uppercase tracking-[0.14em] text-wb-taupe">Free to join</p>
        <h2 className="mt-2 text-[24px] text-wb-ink">Join with your email</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-wb-soft">Check in each morning and Bestie plans your day. No card needed.</p>
        <JoinLink source="bestie_tab" className="mt-5 w-full" />
        <button type="button" onClick={() => onJoin('login')} className="mt-3 block w-full text-[14px] text-wb-plum underline underline-offset-4">
          I already have an account
        </button>
      </div>
    );
  }
  const name = displayName(user);
  return (
    <div className="flex items-center gap-4 rounded-[18px] bg-wb-stone p-5">
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-wb-plum text-[24px] text-white" style={{ fontFamily: 'var(--font-wb-serif)' }}>
        {name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[20px] font-medium text-wb-ink">{name}</p>
        <p className="text-[14px] text-wb-taupe">Free member</p>
      </div>
      <Link to="/profile" className="shrink-0 rounded-full border border-wb-plum/40 px-4 py-2 text-[14px] text-wb-plum hover:border-wb-plum">
        Edit
      </Link>
    </div>
  );
}

export default function BestiePage() {
  const navigate = useNavigate();
  // Same sign-in as Join (magic link or Google); /join then sends a Member on to her plan.
  const join = () => {
    ctaClick('Log in', 'bestie_tab');
    navigate(JOIN_PATH);
  };

  return (
    <Screen className="pb-16 pt-24">
      <Eyebrow>The Bestie community</Eyebrow>
      <h1 className="mt-3 text-[36px] leading-[1.05] text-wb-ink">Find your people</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-wb-soft">Women in Dubai who move, eat well and show up for each other. Everyone can join for free.</p>

      <div className="mt-8">
        <YourProfile onJoin={join} />
      </div>

      <section id="stepsisters" className="mt-12 scroll-mt-24">
        <Eyebrow>Stepsisters · free</Eyebrow>
        <h2 className="mt-2 text-[24px] text-wb-ink">Meet up in real life</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-wb-soft">
          Free meetups by ORIRI for women in Dubai: walks, coffee and classes together. Come alone, leave with friends.
        </p>
        <MeetupEvents />
        <p className="mt-2 text-[14px] text-wb-taupe">
          New dates go up on{' '}
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="text-wb-plum underline underline-offset-4">
            @ren_reset
          </a>
          .
        </p>
      </section>

    </Screen>
  );
}
