/** Her profile picture, beside her Status: add, change or remove. The first one earns a "That's me" moment. */
import { useRef, useState } from 'react';
import { User } from 'lucide-react';
import { functionClient, type BadgeView } from '../functionClient';
import { toCleanSquareJpeg } from '../bestie/photo';
import { momentsFrom, type Moment } from '../bestie/momentQueue';
import { GameMoment } from '../bestie/GameMoment';

const link = 'text-[14px] text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum disabled:opacity-50';

export function ProfilePhoto({ initial, className, onBadges }: {
  initial?: string | null;
  className?: string;
  /** Badges the upload earned, so the Profile's shelf shows them at once. */
  onBadges?: (badges: BadgeView[]) => void;
}) {
  const [url, setUrl] = useState<string | null>(initial ?? null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [queue, setQueue] = useState<Moment[]>([]);
  const [round, setRound] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const choose = async (file: File | undefined) => {
    if (input.current) input.current.value = ''; // so the same picture can be chosen again
    if (!file) return;
    setBusy(true);
    setNote('');
    try {
      const jpeg = await toCleanSquareJpeg(file);
      if (!jpeg) return setNote('Bestie could not read that picture. Please choose a photo.');
      const r = await functionClient.bestie.setProfilePhoto(jpeg);
      if (!r.ok) return setNote('Bestie could not save your picture. Please try again in a moment.');
      if (r.data.outcome === 'saved') {
        setUrl(r.data.photoUrl);
        if (r.data.newBadges.length) onBadges?.(r.data.newBadges);
        const moments = momentsFrom(null, { ring: { closed: false, grade: null }, newBadges: r.data.newBadges }, true);
        if (moments.length) {
          setQueue(moments);
          setRound((n) => n + 1);
        }
      } else if (r.data.outcome === 'refused') setNote(r.data.message);
      else setNote('Bestie could not save your picture. Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setNote('');
    try {
      const r = await functionClient.bestie.deleteProfilePhoto();
      if (r.ok && r.data.outcome === 'deleted') setUrl(null);
      else setNote('Bestie could not remove your picture. Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <div className="flex flex-col items-center gap-1.5">
        {url ? (
          <img src={url} alt="Your profile picture" className="h-16 w-16 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full border border-wb-sand bg-wb-stone text-wb-taupe">
            <User className="h-7 w-7" strokeWidth={1.4} />
          </span>
        )}
        <input ref={input} id="wb-photo-input" type="file" accept="image/*" className="sr-only" onChange={(e) => void choose(e.target.files?.[0])} />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={link}>
          {busy ? 'Saving…' : url ? 'Change' : 'Add photo'}
        </button>
        {url && !busy && (
          <button type="button" onClick={() => void remove()} className={link + ' !text-wb-soft'}>
            Remove
          </button>
        )}
      </div>
      {note && (
        <p role="alert" className="mt-2 text-[14px] text-wb-soft">
          {note}
        </p>
      )}
      {queue.length > 0 && <GameMoment key={round} queue={queue} onEmpty={() => setQueue([])} />}
    </div>
  );
}
