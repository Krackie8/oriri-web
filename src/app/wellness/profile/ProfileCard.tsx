/**
 * Her Profile card (12-19), the part she is proud to share: her photo melting into a warm plum glow, her name
 * (or her Status when she has not given one), "Blooming in …", three numbers on frosted chips, her first badges
 * and "Share my profile". It never shows a Level number, because she can share it.
 */
import { useState } from 'react';
import { Award, Pencil, Share2 } from 'lucide-react';
import type { BadgeView } from '../functionClient';
import { track } from '../analytics/track';
import { PILLAR_LABEL } from './progressView';
import { profileCardImage, shareOrSave } from './shareCard';
import { cardShareLink, cardShareText } from './progressView';

type Axis = keyof typeof PILLAR_LABEL;

export function ProfileCard({
  photoUrl,
  title,
  status,
  blooming,
  stats,
  badges,
  inviteCode,
  onEdit,
  onAddPhoto,
}: {
  photoUrl: string | null;
  title: string;
  status: string | null;
  blooming: Axis;
  stats: { n: number; label: string }[];
  badges: BadgeView[];
  inviteCode?: string;
  onEdit: () => void;
  onAddPhoto: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const text = cardShareText(status ?? title, inviteCode);
  const share = async () => {
    setBusy(true);
    setNote(null);
    const card = { title, status, blooming: PILLAR_LABEL[blooming], stats };
    // A picture the canvas cannot read (no CORS) leaves the card on its warm ground instead.
    const blob = (await profileCardImage({ ...card, photoUrl }).catch(() => null)) ?? (photoUrl ? await profileCardImage({ ...card, photoUrl: null }).catch(() => null) : null);
    const r = blob ? await shareOrSave(blob, text, 'oriri-card.png', 'My Wellness Bestie card').catch(() => null) : null;
    setBusy(false);
    if (!r) return setNote('Bestie could not make your card right now. Please try again in a moment.');
    if (r === 'saved') setNote(`Saved to your downloads. Add this link when you share it: ${cardShareLink(inviteCode)}`);
    track('profile_card_share', { how: r });
  };
  const shown = badges.slice(0, 3);
  return (
    <div>
      <article
        aria-label="Your profile card"
        className="relative overflow-hidden rounded-[28px] bg-wb-plum shadow-[0_24px_48px_-24px_rgba(107,63,38,.55)] ring-1 ring-black/5"
      >
        <div className="relative aspect-[4/5]">
          {photoUrl ? (
            <img src={photoUrl} alt="Your profile picture" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_30%_10%,#E9D9C2_0%,#C9A27E_38%,#6B3F26_100%)]">
              <button
                type="button"
                onClick={onAddPhoto}
                className="wb-press absolute left-1/2 top-[12%] flex h-28 w-28 -translate-x-1/2 flex-col items-center justify-center rounded-full border border-white/50 bg-white/15 text-[13px] text-white backdrop-blur-sm"
              >
                <span aria-hidden className="text-[30px] leading-none">
                  +
                </span>
                Add a photo
              </button>
            </div>
          )}
          {/* The glow: the photo melts into warm plum so the words always read. */}
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[72%] bg-gradient-to-b from-transparent via-[rgba(78,45,27,.72)] via-45% to-[#4E2D1B]" />
          <button
            type="button"
            onClick={onEdit}
            className="wb-press absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-2 text-[13px] text-white ring-1 ring-white/25 backdrop-blur-md"
          >
            <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden /> Edit
          </button>
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            <p className="text-[11px] uppercase tracking-[0.18em] text-white/80">Wellness Bestie</p>
            <h1 className="mt-1.5 break-words text-[34px] font-normal leading-[1.05]" style={{ fontFamily: 'var(--font-wb-serif)' }}>
              {title}
            </h1>
            <p className="mt-1.5 text-[15px] text-white/90">
              {status ? `${status} · ` : ''}Blooming in {PILLAR_LABEL[blooming]}
            </p>
            {!status && (
              <button type="button" onClick={onEdit} className="wb-press mt-1 text-[13px] text-white/80 underline underline-offset-4">
                Add your name
              </button>
            )}
            <div className="mt-4 flex gap-2">
              {stats.map((s) => (
                <span key={s.label} className="flex flex-1 flex-col rounded-[14px] bg-white/14 px-3 py-2 ring-1 ring-white/20 backdrop-blur-md">
                  <span className="text-[20px] leading-none" style={{ fontFamily: 'var(--font-wb-serif)' }}>
                    {s.n}
                  </span>
                  <span className="mt-1 text-[12px] text-white/80">{s.label}</span>
                </span>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              {shown.length > 0 ? (
                <ul className="flex -space-x-2" aria-label={`${badges.length} badges`}>
                  {shown.map((b) => (
                    <li key={b.key} title={b.name} className="flex h-9 w-9 items-center justify-center rounded-full bg-wb-gold-soft ring-2 ring-[#4E2D1B]">
                      <Award className="h-4 w-4 text-wb-plum" strokeWidth={1.6} aria-hidden />
                    </li>
                  ))}
                  {badges.length > shown.length && (
                    <li className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-[12px] ring-2 ring-[#4E2D1B] backdrop-blur-sm">
                      +{badges.length - shown.length}
                    </li>
                  )}
                </ul>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => void share()}
                disabled={busy}
                className="wb-press flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[14px] font-medium text-wb-ink disabled:opacity-70"
              >
                <Share2 className="h-4 w-4" strokeWidth={1.8} aria-hidden /> {busy ? 'Making your card…' : 'Share my profile'}
              </button>
            </div>
          </div>
        </div>
      </article>
      {note && (
        <p role="status" className="mt-2 break-words text-[14px] text-wb-taupe">
          {note}
        </p>
      )}
    </div>
  );
}
