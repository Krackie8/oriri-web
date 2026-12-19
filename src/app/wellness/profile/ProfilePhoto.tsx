/**
 * Her profile picture: choose, change or remove it. The card and the edit sheet share this hook. The first picture
 * earns a "That's me" moment, played here.
 */
import { useRef, useState } from 'react';
import { functionClient, type BadgeView } from '../functionClient';
import { toCleanSquareJpeg } from '../bestie/photo';
import { momentsFrom, type Moment } from '../bestie/momentQueue';
import { GameMoment } from '../bestie/GameMoment';

export function useProfilePhoto(initial: string | null | undefined, onBadges?: (badges: BadgeView[]) => void) {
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

  /** The hidden file input: render once, anywhere on the page. */
  const fileInput = (
    <input ref={input} id="wb-photo-input" type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void choose(e.target.files?.[0])} />
  );
  /**
   * The badge moment (That's me). Render it only when no sheet is open: a moment under a sheet's backdrop can be
   * neither seen nor dismissed. It waits in the queue and plays once the sheet closes.
   */
  const moment = queue.length > 0 ? <GameMoment key={round} queue={queue} onEmpty={() => setQueue([])} /> : null;

  return { url, busy, note, pick: () => input.current?.click(), remove, fileInput, moment };
}
