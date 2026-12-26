/**
 * "Done something else today?" (spec 2026-12-26): she types what she did and taps one Pillar, and it is saved. For signed-in
 * Members, right under the recommendations. Her words are masked from session recordings, and analytics gets only the Pillar.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { functionClient, type JournalEntry, type Progress } from '../functionClient';
import type { Pillar } from '../functionClient/bestie';
import { track } from '../analytics/track';
import { PLAN_PILLAR } from './engine';
import { FOCUSES, PILLAR_NAME } from './focus';
import { Card, PillButton, PillarIcon, TickMark, cx } from './kit';
import { PhotoAdd } from './PhotoAdd';
import { toCleanJpeg } from './photo';

const LINK = 'h-11 text-[14px] text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum aria-disabled:opacity-50';
export const MAX_OWN = 80;

/** A v4 id. `randomUUID` is missing on phones before 2022. */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
}

/** The server's list, with what she saved since it was asked for, and without what she undid. */
export const mergeEntries = (here: JournalEntry[], list: JournalEntry[], added: ReadonlySet<string>, undone: ReadonlySet<string>): JournalEntry[] => [
  ...list.filter((e) => !undone.has(e.completionId)),
  ...here.filter((e) => added.has(e.completionId) && !list.some((x) => x.completionId === e.completionId)),
];

export function OwnActivities({ reloadKey, onSaved, onChanged }: {
  /** Goes up when her Journal changed one of these. */
  reloadKey: number;
  /** Her Level or Status may have moved. */
  onSaved: (p: Progress) => void;
  /** Her Journal should load again. */
  onChanged: () => void;
}) {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(true);
  // What is being saved now: 'new', or an entry's id. One never holds up another.
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const start = (id: string) => setBusy((b) => new Set(b).add(id));
  const stop = (id: string) => setBusy((b) => new Set([...b].filter((x) => x !== id)));
  const [note, setNote] = useState<{ id: string | null; text: string } | null>(null);
  const [said, setSaid] = useState('');
  // One id for one draft, however often it is sent: if a reply is lost, trying again cannot save it twice.
  const draft = useRef<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const more = useRef<HTMLDivElement>(null);
  /** Where the focus goes once the screen has changed: the control she used is gone. */
  const [focus, setFocus] = useState<{ to: 'box' | 'more' } | null>(null);
  useEffect(() => {
    if (focus?.to === 'box') box.current?.focus();
    if (focus?.to === 'more') more.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [focus]);

  // What she added or undid here. A list asked for before that must not take it back.
  const added = useRef(new Set<string>()), undone = useRef(new Set<string>());
  const pictures = useRef<string[]>([]);
  useEffect(() => () => pictures.current.forEach((u) => URL.revokeObjectURL(u)), []);
  useEffect(() => {
    let live = true;
    functionClient.bestie.own().then((r) => {
      if (!live || !r.ok) return;
      setEntries((l) => mergeEntries(l, r.data, added.current, undone.current));
      // The first look shows what she has, unless she has already started on another.
      if (r.data.length && reloadKey === 0 && !box.current?.value && document.activeElement !== box.current) setOpen(false);
    });
    return () => {
      live = false;
    };
  }, [reloadKey]);

  const save = async (pillar: Pillar) => {
    const sent = text.trim().replace(/\s+/g, ' ');
    if (busy.has('new') || !sent) return;
    start('new');
    setNote(null);
    draft.current ??= newId();
    const r = await functionClient.bestie.addOwn({ id: draft.current, text: sent, pillar });
    stop('new');
    if (!r.ok) return setNote({ id: null, text: 'That didn’t save. Tap a Pillar to try again.' });
    const d = r.data;
    if (d.outcome !== 'saved') {
      draft.current = null;
      return setNote({ id: null, text: d.outcome === 'refused' ? d.message : 'That didn’t save. Reload the page and try again.' });
    }
    draft.current = null;
    added.current.add(d.entry.completionId);
    setEntries((l) => [...l.filter((e) => e.completionId !== d.entry.completionId), d.entry]);
    onSaved(d.progress);
    onChanged();
    // An earlier try was saved after all, and she has changed her words or Pillar since: keep what she has now.
    if (d.entry.title !== sent || d.entry.pillars[0] !== pillar) return setNote({ id: null, text: 'Your first one was saved after all. Tap a Pillar to add this one too.' });
    setText('');
    setOpen(false);
    setSaid('Saved to your Journal.');
    setFocus({ to: 'more' });
    track('own_activity_add', { pillar });
  };
  const undo = async (e: JournalEntry) => {
    if (busy.has(e.completionId)) return;
    start(e.completionId);
    setNote(null);
    const r = await functionClient.bestie.undoOwn(e.completionId);
    stop(e.completionId);
    if (!r.ok) return setNote({ id: e.completionId, text: 'Bestie could not undo that right now. Please try again.' });
    if (r.data.outcome !== 'undone') return setNote({ id: e.completionId, text: 'That can only be undone on the day you added it.' });
    undone.current.add(e.completionId);
    setEntries((l) => l.filter((x) => x.completionId !== e.completionId));
    // Her words go back in the box, unless she is already writing something else.
    setText((t) => t || e.title);
    setOpen(true);
    setSaid('Undone.');
    setFocus({ to: 'box' });
    track('own_activity_undo', { pillar: e.pillars[0] });
    onChanged();
  };
  const addPhoto = async (e: JournalEntry, file: File) => {
    if (busy.has(e.completionId)) return;
    const say = (t: string) => setNote({ id: e.completionId, text: t });
    start(e.completionId);
    setNote(null);
    const jpeg = await toCleanJpeg(file);
    const r = jpeg ? await functionClient.bestie.addOwnPhoto(e.completionId, jpeg) : null;
    stop(e.completionId);
    if (!jpeg) return say('Bestie could not read that photo. Try another one.');
    if (!r?.ok) return say('Bestie could not save the photo right now. Please try again.');
    if (r.data.outcome === 'refused') return say(r.data.message);
    if (r.data.outcome !== 'saved') return say('This one has changed. Reload the page to see your latest day.');
    const photoUrl = URL.createObjectURL(jpeg);
    pictures.current.push(photoUrl);
    setEntries((l) => l.map((x) => (x.completionId === e.completionId ? { ...x, photoUrl } : x)));
    setSaid('Photo saved to your Journal.');
    onChanged();
  };

  return (
    <section className="mt-8" aria-labelledby="wb-own">
      <h2 id="wb-own" className="text-[24px] text-wb-ink">
        Done something else today?
      </h2>
      {entries.length > 0 && (
        <ul className="mt-3 space-y-3">
          {entries.map((e) => (
            <OwnCard
              key={e.completionId}
              entry={e}
              busy={busy.has(e.completionId)}
              note={note?.id === e.completionId ? note.text : null}
              onUndo={() => void undo(e)}
              onPhoto={(f) => void addPhoto(e, f)}
            />
          ))}
        </ul>
      )}
      {open ? (
        <OwnBox ref={box} text={text} busy={busy.has('new')} note={note && note.id === null ? note.text : null} onText={setText} onPick={(p) => void save(p)} />
      ) : (
        <div ref={more} className="mt-3">
          <PillButton
            tone="outline"
            size="md"
            className="w-full"
            onClick={() => {
              setOpen(true);
              setFocus({ to: 'box' });
            }}
          >
            <Plus aria-hidden className="h-4 w-4" strokeWidth={1.7} /> Add something else
          </PillButton>
        </div>
      )}
      <p role="status" className="sr-only">
        {said}
      </p>
    </section>
  );
}

/** One she added: ticked, in her own words. */
export function OwnCard({ entry, busy, note, onUndo, onPhoto }: { entry: JournalEntry; busy: boolean; note: string | null; onUndo: () => void; onPhoto: (f: File) => void }) {
  const pillar = entry.pillars[0];
  return (
    <Card as="li" className="wb-arrive !border-wb-sage p-4">
      <div className="flex gap-3.5">
        <span aria-hidden className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-wb-sage">
          <TickMark on className="h-[18px] w-[18px] text-wb-shell" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[14px] text-wb-taupe">
            <PillarIcon pillar={PLAN_PILLAR[pillar]} className="h-4 w-4 text-wb-plum" />
            {PILLAR_NAME[pillar]}
          </p>
          <p data-clarity-mask="true" className="mt-1 break-words font-wb-serif text-[19px] leading-[1.25] text-wb-ink">
            {entry.title}
          </p>
          {entry.photoUrl && <img data-clarity-mask="true" src={entry.photoUrl} alt={`Your photo for ${entry.title}`} className="mt-3 max-h-44 rounded-[12px] object-cover" />}
          <div className="mt-1 flex flex-wrap items-center gap-x-5">
            <PhotoAdd busy={busy} onFile={onPhoto} label={entry.photoUrl ? 'Change photo' : 'Add a photo'} of={entry.title} className="h-11" />
            <button type="button" aria-label={`Undo ${entry.title}`} aria-disabled={busy} onClick={onUndo} className={LINK}>
              Undo
            </button>
          </div>
          {note && (
            <p role="alert" className="text-[14px] text-wb-taupe">
              {note}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

/** The box, and once she has typed, the four Pillars. Tapping one saves it. */
export const OwnBox = React.forwardRef<HTMLInputElement, { text: string; busy: boolean; note: string | null; onText: (t: string) => void; onPick: (p: Pillar) => void }>(
  function OwnBox({ text, busy, note, onText, onPick }, ref) {
    const pillars = useRef<HTMLDivElement>(null);
    return (
      <div className="mt-3">
        <input
          ref={ref}
          value={text}
          onChange={(e) => onText(e.target.value)}
          onKeyDown={(e) => {
            // Enter saves nothing by itself: it moves on to the Pillars.
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) pillars.current?.querySelector('button')?.focus();
          }}
          readOnly={busy}
          maxLength={MAX_OWN}
          autoComplete="off"
          enterKeyHint="next"
          aria-label="What did you do?"
          placeholder="For example, padel with friends"
          data-clarity-mask="true"
          className="w-full rounded-[14px] border border-wb-tile bg-wb-shell px-3.5 py-3 text-[16px] text-wb-ink placeholder:text-wb-taupe focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum"
        />
        {text.trim() && (
          <div ref={pillars} role="group" aria-labelledby="wb-own-pick" className="wb-arrive">
            <p id="wb-own-pick" className="mt-3 text-[15px] text-wb-soft">
              {busy ? 'Saving…' : 'Tap where it fits best'}
            </p>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {FOCUSES.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-disabled={busy}
                  onClick={() => onPick(p)}
                  className={cx(
                    'wb-press flex min-w-0 flex-col items-center gap-1.5 rounded-[16px] border border-wb-tile bg-wb-shell px-0.5 pb-3 pt-3.5 text-[14px] text-wb-ink hover:border-[#B9A995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum',
                    busy && 'opacity-50',
                  )}
                >
                  <PillarIcon pillar={PLAN_PILLAR[p]} className="h-6 w-6 text-wb-plum" />
                  {PILLAR_NAME[p]}
                </button>
              ))}
            </div>
          </div>
        )}
        {note && (
          <p role="alert" className="mt-2 text-[14px] text-wb-soft">
            {note}
          </p>
        )}
      </div>
    );
  },
);
