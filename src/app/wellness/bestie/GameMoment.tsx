/** The short cards after a Completion: the ring closing, a Level, a badge, and a new Status she can share. One at a time. */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { Card, Eyebrow } from './kit';
import { momentPlayer, momentText, type Moment } from './momentQueue';
import { functionClient, type PillarNumbers, type StatusView } from '../functionClient';
import { withArticle } from '../profile/progressView';
import { ShareStatus } from '../profile/ShareStatus';

/**
 * Plays `queue` in order. A card leaves after MOMENT_MS or on a tap; a Status waits for her (she may share it).
 * `onEmpty` runs once, after the last card. Give it a new `key` for a new queue.
 */
export function GameMoment({ queue, onEmpty }: { queue: Moment[]; onEmpty: () => void }) {
  const [current, setCurrent] = useState<Moment | null>(null);
  const finish = useRef(onEmpty);
  finish.current = onEmpty;
  const player = useRef<ReturnType<typeof momentPlayer> | null>(null);
  const next = () => player.current?.next();

  useEffect(() => {
    const p = momentPlayer(queue, setCurrent, () => {
      setCurrent(null);
      finish.current();
    });
    player.current = p;
    p.next();
    return p.stop;
  }, [queue]);

  if (!current) return null;
  if (current.kind === 'status') return <StatusMoment status={current.status} onClose={next} />;

  const { title, line } = momentText(current);
  return (
    <div className="fixed inset-0 z-50">
      {/* Said once, however long the card stays. */}
      <p role="status" className="sr-only">{line ? `${title}. ${line}` : title}</p>
      <button
        type="button"
        onClick={next}
        aria-label="Dismiss"
        className="absolute inset-0 flex w-full items-center justify-center bg-wb-ink/30 px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-wb-plum"
      >
        <span aria-hidden className="wb-moment block w-full max-w-[320px] rounded-[22px] border border-wb-sand bg-wb-shell p-6 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-wb-plum" strokeWidth={1.4} />
          <span className="mt-2 block font-wb-serif text-[24px] font-normal leading-tight text-wb-ink">{title}</span>
          {line && <span className="mt-1 block text-[14px] text-wb-soft">{line}</span>}
        </span>
      </button>
    </div>
  );
}

/** A new Status (#73): a moment she can share or save. Her Levels for the image come from her Profile. */
function StatusMoment({ status, onClose }: { status: StatusView; onClose: () => void }) {
  const [levels, setLevels] = useState<PillarNumbers | null>(null);
  useEffect(() => {
    let live = true;
    functionClient.bestie.profile().then((r) => live && r.ok && r.data.outcome === 'profile' && setLevels(r.data.profile.levels));
    return () => {
      live = false;
    };
  }, [status.name]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-wb-ink/30 px-6 py-6">
      <Card as="section" className="wb-moment w-full max-w-[360px] p-5 text-center">
        <p role="status" className="sr-only">A new Status. You’re now {withArticle(status.name)}.</p>
        <Sparkles className="mx-auto h-6 w-6 text-wb-plum" strokeWidth={1.4} aria-hidden />
        <Eyebrow className="mt-2">A new Status</Eyebrow>
        <h2 className="mt-1 font-wb-serif text-[26px] font-normal leading-tight text-wb-ink">You’re now {withArticle(status.name)}</h2>
        {levels && <ShareStatus name={status.name} levels={levels} className="mt-4" />}
        <div className="mt-4 flex items-center justify-center gap-4 text-[14px]">
          <Link to="/profile" className="text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum">
            See your Profile
          </Link>
          <button type="button" onClick={onClose} className="text-wb-soft underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum">
            Close
          </button>
        </div>
      </Card>
    </div>
  );
}
