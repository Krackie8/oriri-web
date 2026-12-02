/**
 * Her choices after Join (DEC-029).
 * - MarketingAsk: the one-time marketing question on the Day screen, after she completes her whole Day plan.
 * - YourChoices: the Profile switches for "Make Bestie mine" and Oriri's marketing emails.
 * Every change is a new bestie.consents row in the edge function; the browser only sends her answer.
 */
import React, { useEffect, useState } from 'react';
import { functionClient, type ConsentChoice, type ConsentChoices } from '../functionClient';
import { Card, PillButton } from '../bestie/kit';
import { MARKETING_ASK, marketingAskShows, marketingWord } from './choicesView';

function useChoices(enabled: boolean) {
  const [choices, setChoices] = useState<ConsentChoices | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    functionClient.member.choices().then((r) => live && r.ok && r.data.outcome === 'choices' && setChoices(r.data.choices));
    return () => {
      live = false;
    };
  }, [enabled]);
  const save = async (choice: ConsentChoice, granted: boolean) => {
    const r = await functionClient.member.setChoice(choice, granted);
    if (r.ok && r.data.outcome === 'choices') {
      setChoices(r.data.choices);
      return true;
    }
    return false;
  };
  return { choices, save };
}

export function MarketingAsk({ items }: { items: { done: boolean }[] }) {
  const allDone = items.length > 0 && items.every((i) => i.done);
  const { choices, save } = useChoices(allDone);
  const [answered, setAnswered] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (answered === null && !marketingAskShows(choices, items)) return null;
  const answer = async (granted: boolean) => {
    setBusy(true);
    setFailed(false);
    if (await save('marketing', granted)) setAnswered(granted);
    else setFailed(true);
    setBusy(false);
  };
  return (
    <Card className="mt-6 p-5">
      {answered === null ? (
        <>
          <p className="font-wb-serif text-[20px] text-wb-ink">{MARKETING_ASK.title}</p>
          <p className="mt-2 text-[16px] text-wb-soft">{MARKETING_ASK.line}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <PillButton tone="plum" size="md" disabled={busy} onClick={() => void answer(true)}>
              {MARKETING_ASK.yes}
            </PillButton>
            <PillButton tone="outline" size="md" disabled={busy} onClick={() => void answer(false)}>
              {MARKETING_ASK.no}
            </PillButton>
          </div>
          {failed && (
            <p role="alert" className="mt-3 text-[15px] text-wb-soft">
              Bestie could not save that. Please try again in a moment.
            </p>
          )}
        </>
      ) : (
        <p className="text-[15px] text-wb-soft">
          {answered ? 'Done. Oriri news will come to your inbox.' : 'Got it. No emails from Oriri.'} {MARKETING_ASK.after}
        </p>
      )}
    </Card>
  );
}

export function YourChoices({ className }: { className?: string }) {
  const { choices, save } = useChoices(true);
  const [busy, setBusy] = useState<ConsentChoice | null>(null);
  const [failed, setFailed] = useState(false);
  if (!choices) return null;
  const flip = async (choice: ConsentChoice, granted: boolean) => {
    setBusy(choice);
    setFailed(false);
    if (!(await save(choice, granted))) setFailed(true);
    setBusy(null);
  };
  const rows: { choice: ConsentChoice; title: string; line: string; on: boolean; word: string }[] = [
    { choice: 'bestie', title: 'Make Bestie mine', line: 'Keep my Check-ins and learn what I love.', on: choices.bestie === true, word: choices.bestie ? 'On' : 'Off' },
    { choice: 'marketing', title: 'Oriri news by email', line: 'News, events and offers.', on: choices.marketing === true, word: marketingWord(choices.marketing) },
  ];
  return (
    <section className={className} aria-labelledby="wb-choices">
      <h2 id="wb-choices" className="text-[22px] text-wb-ink">
        Your choices
      </h2>
      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <Card as="li" key={r.choice} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <span>
              <span className="block text-[16px] text-wb-ink">{r.title}</span>
              <span className="block text-[14px] text-wb-taupe">
                {r.line} · {r.word}
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={r.on}
              aria-label={r.title}
              disabled={busy !== null}
              onClick={() => void flip(r.choice, !r.on)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2 ${r.on ? 'bg-wb-sage' : 'bg-[#DCD2C5]'} disabled:opacity-60`}
            >
              <span aria-hidden className={`absolute top-1 h-5 w-5 rounded-full bg-wb-shell transition-all ${r.on ? 'left-6' : 'left-1'}`} />
            </button>
          </Card>
        ))}
      </ul>
      {failed && (
        <p role="alert" className="mt-3 text-[15px] text-wb-soft">
          Bestie could not save that. Please try again in a moment.
        </p>
      )}
    </section>
  );
}
