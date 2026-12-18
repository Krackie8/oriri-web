/** Her one minute with Bestie: a full-screen sheet with a slow circle to breathe with. The words are drafts for Ren. */
import { useEffect, useRef, useState } from 'react';
import { Sheet } from './Sheet';
import { PillButton } from './kit';
import { FIRST_BREATH_SECONDS, breathPhase } from './firstBreath';
import { reducedMotion } from '../design/motion';

const WORD = { in: 'Breathe in', hold: 'Hold', out: 'Breathe out' } as const;
/** How long each phase takes to move the circle, in seconds; the hold keeps it where it is. */
const MOVE_S = { in: 4, hold: 0, out: 4 } as const;
const TICK_MS = 200;

/** `onDone` after the full minute, `onSkip` for any other way out (Skip, Escape, the backdrop, a pull down). */
export function FirstBreath({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const finished = useRef(false);
  const [still] = useState(reducedMotion);
  return (
    <Sheet
      onClose={() => (finished.current ? onDone() : onSkip())}
      labelledBy="first-breath-title"
      className="min-h-[92dvh]"
    >
      {(close) => <Minute still={still} onFinish={() => { finished.current = true; close(); }} onSkip={close} />}
    </Sheet>
  );
}

function Minute({ still, onFinish, onSkip }: { still: boolean; onFinish: () => void; onSkip: () => void }) {
  const [elapsed, setElapsed] = useState(0);
  const finish = useRef(onFinish);
  finish.current = onFinish;
  useEffect(() => {
    const start = performance.now();
    const t = setInterval(() => {
      const ms = performance.now() - start;
      setElapsed(ms);
      if (ms >= FIRST_BREATH_SECONDS * 1000) {
        clearInterval(t);
        finish.current();
      }
    }, TICK_MS);
    return () => clearInterval(t);
  }, []);

  const { phase, secondsLeft } = breathPhase(elapsed);
  // The circle grows through the in-breath, rests full through the hold, and shrinks through the out-breath.
  const scale = phase === 'out' ? 0.62 : 1;
  return (
    <div className="flex min-h-[calc(92dvh-32px)] flex-col items-center pb-2 text-center">
      <h2 id="first-breath-title" className="mt-6 text-[26px] font-normal leading-tight text-wb-ink">
        Take one minute with me
      </h2>
      <p className="mt-2 max-w-[28ch] text-[16px] leading-relaxed text-wb-soft">
        Breathe slowly, just here. Then we’ll look at your day.
      </p>
      <div className="flex flex-1 flex-col items-center justify-center gap-8 py-8">
        <div
          aria-hidden
          data-testid="breath-circle"
          className="h-44 w-44 rounded-full border border-wb-sand bg-wb-gold-soft"
          style={
            still
              ? undefined
              : { transform: `scale(${scale})`, transition: `transform ${MOVE_S[phase]}s ease-in-out`, willChange: 'transform' }
          }
        />
        <p role="status" className="text-[20px] text-wb-ink">
          {WORD[phase]}
        </p>
        <p className="text-[14px] text-wb-taupe">{secondsLeft} seconds left</p>
      </div>
      <PillButton tone="outline" onClick={onSkip} className="w-full">
        Skip
      </PillButton>
    </div>
  );
}
