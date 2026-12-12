import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, Mic, ShoppingBag, Sparkles, UserRound } from 'lucide-react';

/**
 * One bottom bar for the whole app: Home, Podcast (Tea for Two), Bestie (today's planner, in the middle),
 * Shop (coming soon) and Profile (log in / your account). The free planner (/plan/...) lights Bestie.
 * Paper ground, plum active state, thin line icons.
 */
export type Tab = 'home' | 'podcast' | 'bestie' | 'shop' | 'profile';

const under = (pathname: string, root: string) => pathname === root || pathname.startsWith(`${root}/`);

export function currentTab(pathname: string): Tab {
  if (pathname.startsWith('/episode') || pathname.startsWith('/podcast')) return 'podcast';
  if (pathname.startsWith('/shop') || pathname.startsWith('/store')) return 'shop';
  if (under(pathname, '/bestie') || under(pathname, '/plan')) return 'bestie';
  if (pathname.startsWith('/profile')) return 'profile';
  return 'home';
}

interface BottomTabBarProps {
  onShowLogin?: () => void;
}

const TABS: { id: Tab; icon: typeof Home; label: string; path: string }[] = [
  { id: 'home', icon: Home, label: 'Home', path: '/' },
  { id: 'podcast', icon: Mic, label: 'Podcast', path: '/podcast' },
  { id: 'bestie', icon: Sparkles, label: 'Bestie', path: '/bestie' },
  // Coming soon page for now; later ORIRI merch and affiliate picks
  { id: 'shop', icon: ShoppingBag, label: 'Shop', path: '/shop' },
  { id: 'profile', icon: UserRound, label: 'Profile', path: '/profile' },
];

export default function BottomTabBar(_props: BottomTabBarProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const current = currentTab(pathname);

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-wb-sand bg-wb-paper pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid h-16 max-w-[430px] grid-cols-5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const on = current === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => navigate(t.path)}
              aria-current={on ? 'page' : undefined}
              className={`group relative flex flex-col items-center justify-center gap-1 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-wb-plum ${
                on ? 'font-medium text-wb-plum' : 'text-wb-soft hover:text-wb-ink'
              }`}
            >
              <Icon
                className="h-[22px] w-[22px] transition-[scale] duration-150 ease-(--wb-ease-out) group-active:scale-90 motion-reduce:transition-none"
                strokeWidth={on ? 1.6 : 1.4}
                fill={on ? 'currentColor' : 'none'}
                fillOpacity={0.14}
              />
              <span className="text-[12px] leading-none" style={{ fontFamily: "'Figtree', system-ui, sans-serif" }}>
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
