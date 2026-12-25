/** "Know a good spot?": a quiet text link under today's plan, and the sheet it opens. For signed-in Members only. */
import React, { useEffect, useRef, useState } from 'react';
import { functionClient, type SuggestInput, type SuggestOutcome } from '../functionClient';
import type { Result } from '../functionClient';
import { Chip, Eyebrow, PillButton, cx } from './kit';
import { Sheet } from './Sheet';
import { normaliseWebsite, usableWebsite, WEBSITE_PROBLEM } from './siteLink';
import { SUGGEST_AREAS, SUGGEST_COPY, SUGGEST_PILLARS, suggestionProblem } from './suggestForm';

type Send = (input: SuggestInput) => Promise<Result<SuggestOutcome>>;
const field =
  'mt-1.5 w-full rounded-[14px] border border-wb-tile bg-wb-shell px-3.5 py-3 text-[16px] text-wb-ink placeholder:text-wb-taupe focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum';

export function SuggestSpot({ send = (i) => functionClient.bestie.suggest(i) }: { send?: Send }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className="mt-6 text-center">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-11 px-2 text-[14px] text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum"
        >
          {SUGGEST_COPY.link}
        </button>
      </p>
      {open && <SuggestSheet send={send} onClose={() => setOpen(false)} />}
    </>
  );
}

function SuggestSheet({ send, onClose }: { send: Send; onClose: () => void }) {
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [area, setArea] = useState('');
  const [pillar, setPillar] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [tried, setTried] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);

  const form = { name, website, area, pillar };
  const problem = suggestionProblem(form);
  const siteProblem = (touched || tried) && !usableWebsite(website) ? WEBSITE_PROBLEM : null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (problem) return setTried(true);
    setBusy(true);
    setMessage(null);
    const r = await send({ name: name.trim(), website: normaliseWebsite(website), area, pillar: pillar as SuggestInput['pillar'] });
    setBusy(false);
    if (!r.ok) return setMessage('Could not send that right now. Please try again.');
    const d = r.data;
    if (d.outcome === 'thanks') return setSent(true);
    if (d.outcome === 'signedOut') return setMessage('Sign in to send a place to Bestie.');
    setMessage(d.message);
  };

  return (
    <Sheet onClose={onClose} labelledBy="wb-suggest-title">
      {(close) => (
        <>
        <p id="wb-suggest-title" className="font-wb-serif text-[22px] leading-tight text-wb-ink">
          {SUGGEST_COPY.link}
        </p>
        {sent ? (
          <>
            <p className="mt-4 text-[16px] leading-relaxed text-wb-soft" role="status">
              {SUGGEST_COPY.done}
            </p>
            <div className="mt-6">
              <PillButton size="md" tone="outline" onClick={close}>
                Close
              </PillButton>
            </div>
          </>
        ) : (
          <form onSubmit={submit} className="mt-4" noValidate>
            <label className="block text-[14px] text-wb-soft" htmlFor="wb-suggest-name">
              {SUGGEST_COPY.name}
            </label>
            <input ref={first} id="wb-suggest-name" className={field} value={name} maxLength={120} autoComplete="off" onChange={(e) => setName(e.target.value)} />

            <label className="mt-4 block text-[14px] text-wb-soft" htmlFor="wb-suggest-site">
              {SUGGEST_COPY.website}
            </label>
            <input
              id="wb-suggest-site"
              className={field}
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://"
              value={website}
              maxLength={300}
              autoComplete="off"
              aria-describedby="wb-suggest-hint"
              aria-invalid={!!siteProblem}
              onChange={(e) => setWebsite(e.target.value)}
              onBlur={() => website.trim() !== '' && setTouched(true)}
            />
            <p id="wb-suggest-hint" className="mt-1 text-[14px] text-wb-taupe">
              {SUGGEST_COPY.hint}
            </p>
            {siteProblem && (
              <p className="mt-1 text-[14px] text-wb-plum" role="alert">
                {siteProblem}
              </p>
            )}

            <label className="mt-4 block text-[14px] text-wb-soft" htmlFor="wb-suggest-area">
              {SUGGEST_COPY.area}
            </label>
            <select id="wb-suggest-area" className={cx(field, 'appearance-auto')} value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">Pick an area</option>
              {SUGGEST_AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <Eyebrow className="mt-4">{SUGGEST_COPY.pillar}</Eyebrow>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={SUGGEST_COPY.pillar}>
              {SUGGEST_PILLARS.map((p) => (
                <Chip key={p.value} role="radio" selected={pillar === p.value} onClick={() => setPillar(p.value)}>
                  {p.label}
                </Chip>
              ))}
            </div>

            {tried && problem && !siteProblem && (
              <p className="mt-4 text-[14px] text-wb-plum" role="alert">
                {problem}
              </p>
            )}
            {message && (
              <p className="mt-4 text-[14px] text-wb-soft" role="alert">
                {message}
              </p>
            )}
            <div className="mt-6 flex items-center gap-4">
              <PillButton type="submit" size="md" disabled={busy}>
                {SUGGEST_COPY.send}
              </PillButton>
              <button type="button" onClick={close} className="h-11 px-1 text-[14px] text-wb-plum underline-offset-4 hover:underline">
                Not now
              </button>
            </div>
          </form>
        )}
        </>
      )}
    </Sheet>
  );
}
