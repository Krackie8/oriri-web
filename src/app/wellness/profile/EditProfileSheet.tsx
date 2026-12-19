/** Edit her card: what Bestie calls her, and her picture. Opened from the card's Edit button or "Add your name". */
import { useState } from 'react';
import { Sheet } from '../bestie/Sheet';
import { PillButton } from '../bestie/kit';
import { functionClient } from '../functionClient';

const field =
  'mt-2 h-14 w-full rounded-full border border-wb-sand bg-wb-paper px-5 text-[16px] text-wb-ink outline-none transition-colors duration-200 placeholder:text-wb-taupe/70 focus:border-wb-plum focus-visible:ring-2 focus-visible:ring-wb-plum';
const link = 'wb-press text-[15px] text-wb-plum underline underline-offset-4 disabled:opacity-50';

export function EditProfileSheet({
  name,
  photo,
  onName,
  onClose,
}: {
  name: string | null;
  photo: { url: string | null; busy: boolean; note: string; pick: () => void; remove: () => Promise<void> };
  onName: (name: string | null) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Sheet onClose={onClose} labelledBy="edit-card-title">
      {(close) => {
        const save = async (e: React.FormEvent) => {
          e.preventDefault();
          if (value.trim() === (name ?? '')) return close();
          setBusy(true);
          setError('');
          const r = await functionClient.bestie.setName(value);
          setBusy(false);
          if (r.ok && r.data.outcome === 'saved') {
            onName(r.data.firstName);
            return close();
          }
          setError(r.ok && r.data.outcome === 'refused' ? r.data.message : 'Bestie could not save your name. Please try again in a moment.');
        };
        return (
          <form onSubmit={save} noValidate className="pb-2">
            <h2 id="edit-card-title" className="mt-2 text-[24px] font-normal text-wb-ink">
              Your card
            </h2>
            <label htmlFor="card-name" className="mt-5 block text-[15px] text-wb-ink">
              What should Bestie call you?
            </label>
            <input
              id="card-name"
              autoComplete="given-name"
              autoCapitalize="words"
              maxLength={30}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Your first name"
              aria-describedby="card-name-help"
              className={field}
            />
            <p id="card-name-help" className="mt-2 text-[14px] leading-relaxed text-wb-taupe">
              It goes on your card. Leave it empty and your card shows your Status instead.
            </p>
            {error && (
              <p role="alert" className="mt-2 text-[14px] text-[#9A3F45]">
                {error}
              </p>
            )}

            <p className="mt-6 text-[15px] text-wb-ink">Your photo</p>
            <div className="mt-2 flex items-center gap-5">
              <button type="button" disabled={photo.busy} onClick={photo.pick} className={link}>
                {photo.busy ? 'Saving…' : photo.url ? 'Change photo' : 'Add a photo'}
              </button>
              {photo.url && !photo.busy && (
                <button type="button" onClick={() => void photo.remove()} className={link + ' !text-wb-soft'}>
                  Remove photo
                </button>
              )}
            </div>
            {photo.note && (
              <p role="alert" className="mt-2 text-[14px] text-wb-soft">
                {photo.note}
              </p>
            )}

            <PillButton type="submit" className="mt-7 w-full" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </PillButton>
          </form>
        );
      }}
    </Sheet>
  );
}
