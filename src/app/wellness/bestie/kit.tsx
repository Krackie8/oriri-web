/** Wellness Bestie UI kit: quiet-luxury editorial. Min text 14px, pill buttons, 16–20px cards. */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Coffee, Footprints, HeartHandshake, Salad, type LucideIcon } from 'lucide-react';
import { cx, unsplash } from '../components/ui';
import { withUtm } from '../analytics/utm';
import type { PillarKey } from './picks';
import { JOIN_PATH } from '../join/redirect';
import { ctaClick } from '../analytics/track';

export { cx };

/** The 390px app column. */
export function Screen({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('mx-auto w-full max-w-[430px] px-5', className)}>{children}</div>;
}

export function Eyebrow({ children, className, tone = 'taupe' }: { children: React.ReactNode; className?: string; tone?: 'taupe' | 'ivory' }) {
  return (
    <p className={cx('text-[12px] uppercase tracking-[0.14em]', tone === 'ivory' ? 'text-wb-paper/80' : 'text-wb-taupe', className)}>
      {children}
    </p>
  );
}

/** Kept so existing callers still compile. The new look has no decorative rule. */
export const GoldRule = (_props: { className?: string }) => null;

type BtnTone = 'plum' | 'ivory' | 'outline' | 'gold';
export const btnClass = (tone: BtnTone, size: 'md' | 'lg') =>
  cx(
    'group inline-flex items-center justify-center gap-2 rounded-full font-medium wb-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2 focus-visible:ring-offset-wb-paper disabled:pointer-events-none disabled:opacity-50',
    size === 'lg' ? 'h-[52px] px-7 text-[15px]' : 'h-11 px-5 text-[15px]',
    tone === 'plum' && 'bg-wb-plum text-wb-shell hover:bg-wb-plum/90',
    tone === 'ivory' && 'bg-wb-paper text-wb-plum hover:bg-white',
    (tone === 'outline' || tone === 'gold') && 'border border-[#CDBFAE] text-wb-ink hover:border-wb-plum hover:bg-wb-shell',
  );

interface BtnProps {
  children: React.ReactNode;
  tone?: BtnTone;
  size?: 'md' | 'lg';
  className?: string;
  arrow?: boolean;
  onClick?: () => void;
  tabIndex?: number;
}

export function PillLink({ to, children, tone = 'plum', size = 'lg', className, arrow = false, onClick, tabIndex }: BtnProps & { to: string }) {
  return (
    <Link to={withUtm(to)} onClick={onClick} tabIndex={tabIndex} className={cx(btnClass(tone, size), className)}>
      {children}
      {arrow && <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.7} />}
    </Link>
  );
}

/** "Join free" button: every Join call to action opens /join (GLOSSARY: Join). */
export function JoinLink({ source, tone = 'plum', size = 'lg', className, label = 'Join free' }: Omit<BtnProps, 'children' | 'onClick'> & { source: string; label?: string }) {
  return (
    <PillLink to={JOIN_PATH} tone={tone} size={size} className={className} onClick={() => ctaClick(label, source)}>
      {label}
    </PillLink>
  );
}

export function PillButton({
  children,
  tone = 'plum',
  size = 'lg',
  className,
  arrow,
  onClick,
  type = 'button',
  disabled,
}: BtnProps & { type?: 'button' | 'submit'; disabled?: boolean }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cx(btnClass(tone, size), className)}>
      {children}
      {arrow && <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.7} />}
    </button>
  );
}

/** Selected fill, 1px primary border and 1px inset primary ring. Shared by Chip and Tile. */
export const selectedClass = 'border-wb-plum bg-wb-stone shadow-[inset_0_0_0_1px_#6B3F26]';

export function Chip({
  children,
  selected,
  onClick,
  role = 'checkbox',
  className,
}: {
  children: React.ReactNode;
  selected: boolean;
  onClick: () => void;
  role?: 'checkbox' | 'radio' | 'tab';
  className?: string;
}) {
  // A tab reports aria-selected; a checkbox or radio reports aria-checked.
  const state = role === 'tab' ? { 'aria-selected': selected } : { 'aria-checked': selected };
  return (
    <button
      type="button"
      role={role}
      {...state}
      onClick={onClick}
      className={cx(
        'wb-press h-11 whitespace-nowrap rounded-full border px-4 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum',
        selected ? selectedClass : 'border-wb-tile bg-wb-shell text-wb-ink hover:border-[#B9A995]',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** A choice tile: title and a short line under it. */
export function Tile({
  title,
  sub,
  selected,
  onClick,
  role = 'radio',
  wide = false,
  className,
}: {
  title: string;
  sub?: string;
  selected: boolean;
  onClick: () => void;
  role?: 'checkbox' | 'radio';
  wide?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      onClick={onClick}
      className={cx(
        'wb-press rounded-[20px] border px-[18px] py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum',
        selected ? selectedClass : 'border-wb-tile bg-wb-shell text-wb-ink hover:border-[#B9A995]',
        wide && 'col-span-2',
        className,
      )}
    >
      <span className="block text-[16px] font-medium">{title}</span>
      {sub && <span className="mt-0.5 block text-[14px] text-wb-soft">{sub}</span>}
    </button>
  );
}

export function Card({ children, className, as: As = 'div' }: { children: React.ReactNode; className?: string; as?: 'div' | 'section' | 'li' }) {
  return <As className={cx('rounded-[18px] border border-wb-sand bg-wb-shell', className)}>{children}</As>;
}

/** Real photo (Unsplash ID, URL or imported file) on a stone ground. */
/** An Unsplash id becomes a sized Unsplash URL; an imported file, path, data URI or full URL is used as is. */
export function photoUrl(src: string, w = 800, h?: number) {
  return /^(https?:)?\/\//.test(src) || src.startsWith('/') || src.startsWith('data:') ? src : unsplash(src, w, h);
}

export function Photo({ src, alt = '', className, w = 800, h }: { src: string; alt?: string; className?: string; w?: number; h?: number }) {
  const url = photoUrl(src, w, h);
  // Fades in over the stone ground once it has loaded (or failed, so alt text still shows).
  const [shown, setShown] = useState(false);
  return (
    <div className={cx('overflow-hidden bg-wb-stone', className)}>
      <img
        ref={(el) => {
          if (el?.complete) setShown(true);
        }}
        src={url}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setShown(true)}
        onError={() => setShown(true)}
        className={cx('h-full w-full object-cover transition-opacity duration-300', !shown && 'opacity-0')}
      />
    </div>
  );
}

export const PILLAR_ICON: Record<PillarKey, LucideIcon> = {
  move: Footprints,
  meal: Salad,
  mindset: Coffee,
  meetup: HeartHandshake,
};

export function PillarIcon({ pillar, className }: { pillar: PillarKey; className?: string }) {
  const Icon = PILLAR_ICON[pillar];
  return <Icon aria-hidden className={className} strokeWidth={1.3} />;
}

/** Segmented progress meter. */
export function ProgressBars({ total, done }: { total: number; done: number }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${total}, minmax(0,1fr))` }} aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="h-[3px] overflow-hidden rounded-full bg-[#DCD2C5]">
          <span className="wb-meter block h-full rounded-full bg-wb-plum" style={{ '--at': i < done ? '0%' : '-101%' } as React.CSSProperties} />
        </span>
      ))}
    </div>
  );
}

/** A done meter: sage on a pale track. Decorative, so the words beside it carry the number. */
export function Meter({ pct, className }: { pct: number; className?: string }) {
  const at = Math.min(100, Math.max(0, pct));
  return (
    <div aria-hidden className={cx('overflow-hidden rounded-full bg-[#EEE6DA]', className)}>
      <span className="wb-meter block h-full rounded-full bg-wb-sage" style={{ '--at': at ? `${at - 100}%` : '-101%' } as React.CSSProperties} />
    </div>
  );
}

/** The check that draws itself inside a tick circle. */
export function TickMark({ on, className }: { on: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cx('wb-tick', className)} data-on={on} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5.5 12.5l4.3 4.3L18.5 7.8" pathLength={1} />
    </svg>
  );
}

/** Content that opens inside a card, pushing what is below it down smoothly. */
export function Reveal({ children }: { children: React.ReactNode }) {
  return (
    <div className="wb-reveal">
      <div>{children}</div>
    </div>
  );
}

/** True for a moment after a page opens, so what was already there does not play as if it had just happened. */
export function useSettling(ms = 600): boolean {
  const [settling, setSettling] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setSettling(false), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return settling;
}

/** An on/off switch. Sage means on. */
export function Switch({ on, label, disabled, onClick }: { on: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 before:absolute before:-inset-2 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2 disabled:opacity-60",
        on ? 'bg-wb-sage' : 'bg-[#DCD2C5]',
      )}
    >
      <span aria-hidden className={cx('absolute left-1 top-1 h-5 w-5 rounded-full bg-wb-shell transition-transform duration-200 ease-(--wb-ease-out) motion-reduce:transition-none', on && 'translate-x-5')} />
    </button>
  );
}

/** A loading page with the shape of what is coming, so nothing jumps when it arrives. */
export function LoadingScreen({ label }: { label: string }) {
  const bone = 'animate-pulse bg-wb-stone motion-reduce:animate-none';
  return (
    <Screen className="pb-20 pt-24">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden>
        <div className={cx(bone, 'h-7 w-32 rounded-full')} />
        <div className={cx(bone, 'mt-5 h-10 w-3/4 rounded-[12px]')} />
        <div className={cx(bone, 'mt-3 h-5 w-1/2 rounded-full')} />
        <div className={cx(bone, 'mt-7 h-36 rounded-[18px]')} />
        <div className={cx(bone, 'mt-3 h-28 rounded-[18px]')} />
        <div className={cx(bone, 'mt-3 h-28 rounded-[18px]')} />
      </div>
    </Screen>
  );
}

/** Step header for the plan flow: back link + "Step x of 3". */
export function StepHeader({ back, step, total = 3, title, sub }: { back: string; step?: number; total?: number; title: string; sub?: string }) {
  return (
    <div className="pt-24">
      <div className="flex items-center justify-between">
        <Link to={withUtm(back)} className="-ml-1 inline-flex h-11 items-center gap-1.5 rounded-full px-1 text-[15px] text-wb-soft hover:text-wb-ink">
          <ArrowRight className="h-4 w-4 rotate-180" strokeWidth={1.7} /> Back
        </Link>
        {step && (
          <span className="text-[14px] text-wb-taupe">
            Step {step} of {total}
          </span>
        )}
      </div>
      {step && (
        <div className="mt-3">
          <ProgressBars total={total} done={step} />
        </div>
      )}
      <h1 className="mt-7 text-[30px] font-normal text-wb-ink">
        {title}
      </h1>
      {sub && <p className="mt-2 text-[16px] leading-relaxed text-wb-soft">{sub}</p>}
    </div>
  );
}

/** Fixed and sticky bars sit this far up: the tab bar (h-16 plus its 1px top border) and the phone's bottom safe area. */
export const aboveTabBar = 'bottom-[calc(65px+env(safe-area-inset-bottom))]';

/**
 * Sticky bottom bar: a status line above a row of actions. `safeArea` pads for the phone's home indicator;
 * pass false when the bar already sits above the tab bar, which has that padding. `aboveTabs` lifts the bar to sit
 * just above the tab bar (and drops the safe-area padding, which the tab bar has).
 */
export function FooterBar({ status, children, safeArea = true, aboveTabs = false }: { status: React.ReactNode; children: React.ReactNode; safeArea?: boolean; aboveTabs?: boolean }) {
  return (
    <div className={cx('sticky border-t border-wb-sand bg-wb-paper px-5 pt-3', aboveTabs ? aboveTabBar : 'bottom-0', safeArea && !aboveTabs ? 'pb-[max(16px,env(safe-area-inset-bottom))]' : 'pb-4')}>
      <p aria-live="polite" className="mb-2 text-[14px] text-wb-soft">
        {status}
      </p>
      <div className="flex gap-2.5">{children}</div>
    </div>
  );
}
