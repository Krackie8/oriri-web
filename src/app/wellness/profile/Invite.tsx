/**
 * Her invite link and how many women joined through it (DEC-032). Loads nothing: the Profile gives it the view.
 * Resetting replaces the code; the old link stops working, and women who already joined stay counted.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import { functionClient, type InviteView } from '../functionClient';
import { cx, PillButton } from '../bestie/kit';
import { INVITE_COPY as C, joinedLine, RESET_WARNING } from './inviteView';

export function Invite({ invite, onChange, className }: { invite: InviteView; onChange: (v: InviteView) => void; className?: string }) {
  const [note, setNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  // Keyboard users: focus moves into the confirm when it opens and back to "Get a new link" when it closes.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
    else if (wasConfirming.current) resetRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  const copy = async () => {
    setNote(null);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: C.shareTitle, text: C.shareText, url: invite.link });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    const ok = await navigator.clipboard?.writeText(invite.link).then(() => true, () => false);
    setNote(ok ? C.copied : C.copyFallback(invite.link));
  };

  const reset = async () => {
    setBusy(true);
    setNote(null);
    const r = await functionClient.member.resetInvite().catch(() => null);
    setBusy(false);
    if (r && r.ok) {
      onChange(r.data);
      setConfirming(false);
      return;
    }
    setConfirming(false);
    setNote(C.resetFailed);
  };

  return (
    <section className={cx('rounded-[18px] border border-wb-sand bg-wb-shell p-4', className)} aria-labelledby="wb-invite">
      <h2 id="wb-invite" className="text-[22px] text-wb-ink">
        {C.heading}
      </h2>
      <p className="mt-3 text-[16px] leading-relaxed text-wb-ink">{C.intro}</p>
      <div className="mt-3">
        <PillButton onClick={() => void copy()} tone="outline" size="md">
          <Share2 className="h-4 w-4" strokeWidth={1.6} aria-hidden /> {C.share}
        </PillButton>
      </div>
      <p className="mt-3 text-[15px] text-wb-soft">{joinedLine(invite.joined)}</p>
      {note && (
        <p className="mt-1 break-words text-[14px] text-wb-taupe" role="status">
          {note}
        </p>
      )}
      {confirming ? (
        <div className="mt-3">
          <p className="text-[14px] text-wb-taupe" role="status">
            {RESET_WARNING}
          </p>
          <div className="mt-2 flex gap-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => void reset()}
              className="rounded text-[15px] text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum disabled:opacity-50"
            >
              {busy ? C.making : C.confirmNew}
            </button>
            <button
              ref={cancelRef}
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className="rounded text-[15px] text-wb-taupe underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum disabled:opacity-50"
            >
              {C.keep}
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={resetRef}
          type="button"
          onClick={() => {
            setNote(null);
            setConfirming(true);
          }}
          className="mt-3 rounded py-2 text-[14px] text-wb-taupe underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum"
        >
          {C.newLink}
        </button>
      )}
    </section>
  );
}
