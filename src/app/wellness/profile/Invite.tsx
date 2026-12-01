/**
 * Her invite link and how many women joined through it (DEC-032). Loads nothing: the Profile gives it the view.
 * Resetting replaces the code; the old link stops working, and women who already joined stay counted.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Copy } from 'lucide-react';
import { functionClient, type InviteView } from '../functionClient';
import { PillButton } from '../bestie/kit';
import { joinedLine, RESET_WARNING } from './inviteView';

export function Invite({ invite, onChange, className }: { invite: InviteView; onChange: (v: InviteView) => void; className?: string }) {
  const [note, setNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  // Keyboard users: focus moves into the confirm when it opens and back to "Reset link" when it closes.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
    else if (wasConfirming.current) resetRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  const copy = async () => {
    setNote(null);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Try Bestie on Oriri', url: invite.link });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    const ok = await navigator.clipboard?.writeText(invite.link).then(() => true, () => false);
    setNote(ok ? 'Copied.' : `Copy this link to share it: ${invite.link}`);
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
    setNote('Couldn’t reset your link. Please try again.');
  };

  return (
    <section className={className} aria-labelledby="wb-invite">
      <h2 id="wb-invite" className="text-[22px] text-wb-ink">
        Invite a friend
      </h2>
      <p className="mt-3 break-all text-[16px] text-wb-ink">{invite.link}</p>
      <div className="mt-3">
        <PillButton onClick={() => void copy()} tone="outline" size="md">
          <Copy className="h-4 w-4" strokeWidth={1.6} aria-hidden /> Copy link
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
              className="rounded text-[15px] text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-gold disabled:opacity-50"
            >
              {busy ? 'Resetting…' : 'Confirm'}
            </button>
            <button
              ref={cancelRef}
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className="rounded text-[15px] text-wb-taupe underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-gold disabled:opacity-50"
            >
              Cancel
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
          className="mt-3 rounded py-2 text-[14px] text-wb-taupe underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-gold"
        >
          Reset link
        </button>
      )}
    </section>
  );
}
