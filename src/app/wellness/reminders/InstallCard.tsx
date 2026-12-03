/**
 * "Get Oriri on your phone": one card that does as much of the install as each phone allows.
 * - prompt: Chrome's own install dialog, one tap away.
 * - android-manual: Chrome won't offer the dialog (another browser, or already dismissed), so one line.
 * - ios-guide: Safari has no install button, so a picture guide that opens in place.
 * - in-app: Instagram, TikTok and the like can't install, so open in Safari or Chrome, with Copy link.
 * - hidden: already on the Home Screen, or a computer.
 * Profile shows it on its own card; the Day screen's reminder ask shows it bare, with "Not now".
 */
import React, { useId, useState } from 'react';
import { btnClass, Card, PillButton } from '../bestie/kit';
import { INSTALL_CARD, IOS_STEPS, installMode, type InstallEnv, type InstallMode } from './installView';
import { readInstalled, useInstallPrompt } from './installPrompt';
import { IOS_PICTURES } from './installPictures';
import { isStandalone } from './pushBrowser';
import { REMINDER_ASK } from './reminderView';

type Env = Omit<InstallEnv, 'canPrompt' | 'installed'>;

function readEnv(): Env {
  if (typeof navigator === 'undefined') return { userAgent: '', maxTouchPoints: 0, standalone: true };
  return { userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0, standalone: isStandalone() };
}

const titleClass = 'font-wb-serif text-[20px] text-wb-ink';
const lineClass = 'mt-2 text-[16px] text-wb-soft';
const statusClass = 'mt-3 text-[15px] text-wb-soft';

export function InstallCard({ className, bare, onLater }: { className?: string; bare?: boolean; onLater?: () => void }) {
  const { canPrompt, promptInstall } = useInstallPrompt();
  const [env] = useState(readEnv);
  const [remembered] = useState(readInstalled);
  // Once Chrome's dialog is used the kept prompt is gone, so canPrompt turns false. After an
  // install the card stays in 'prompt' mode to show what to do next; otherwise it falls back.
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'copied' | 'failed' | null>(null);
  const guideId = useId();

  const mode: InstallMode = installed ? 'prompt' : installMode({ ...env, canPrompt, installed: remembered });
  if (mode === 'hidden') return null;

  const install = async () => {
    setBusy(true);
    let r: Awaited<ReturnType<typeof promptInstall>>;
    try {
      r = await promptInstall();
    } catch {
      r = 'dismissed';
    }
    setBusy(false);
    if (r === 'accepted') setInstalled(true);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied('copied');
    } catch {
      setCopied('failed');
    }
  };

  const later = onLater && (
    <PillButton tone="outline" size="md" onClick={onLater}>
      {REMINDER_ASK.no}
    </PillButton>
  );

  let body: React.ReactNode;
  if (mode === 'in-app') {
    body = (
      <>
        <p className={titleClass}>{INSTALL_CARD.inAppTitle}</p>
        <p className={lineClass}>{INSTALL_CARD.inAppLine}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <PillButton tone="outline" size="md" onClick={() => void copy()}>
            {INSTALL_CARD.copy}
          </PillButton>
          {later}
        </div>
        <div role="status">
          {copied === 'copied' && <p className={statusClass}>{INSTALL_CARD.copied}</p>}
          {copied === 'failed' && <p className="mt-3 select-all break-all text-[15px] text-wb-ink">{location.href}</p>}
        </div>
      </>
    );
  } else if (mode === 'prompt') {
    body = (
      <>
        <p className={titleClass}>{INSTALL_CARD.title}</p>
        <p className={lineClass}>{INSTALL_CARD.line}</p>
        {(!installed || later) && (
          <div className="mt-4 flex flex-wrap gap-3">
            {!installed && (
              <PillButton tone="plum" size="md" disabled={busy} onClick={() => void install()}>
                {INSTALL_CARD.button}
              </PillButton>
            )}
            {later}
          </div>
        )}
        <div role="status">{installed && <p className={statusClass}>{INSTALL_CARD.afterAndroid}</p>}</div>
      </>
    );
  } else if (mode === 'android-manual') {
    body = (
      <>
        <p className={titleClass}>{INSTALL_CARD.title}</p>
        <p className={lineClass}>{INSTALL_CARD.line}</p>
        <p className="mt-3 text-[16px] text-wb-ink">{INSTALL_CARD.androidManual}</p>
        <p className="mt-2 text-[16px] text-wb-soft">{INSTALL_CARD.afterAndroid}</p>
        {later && <div className="mt-4">{later}</div>}
      </>
    );
  } else {
    body = (
      <>
        <p className={titleClass}>{INSTALL_CARD.title}</p>
        <p className={lineClass}>{INSTALL_CARD.line}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" aria-expanded={open} aria-controls={guideId} onClick={() => setOpen((o) => !o)} className={btnClass('plum', 'md')}>
            {INSTALL_CARD.showMe}
          </button>
          {later}
        </div>
        <div id={guideId} hidden={!open}>
          <ol className="mt-5 list-decimal space-y-5 pl-5 text-[16px] text-wb-ink marker:text-wb-plum">
            {IOS_STEPS.map((step, i) => {
              const Picture = IOS_PICTURES[i];
              return (
                <li key={step}>
                  <p>{step}</p>
                  <div className="mt-2">
                    <Picture />
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-5 text-[16px] text-wb-soft">{INSTALL_CARD.after}</p>
        </div>
      </>
    );
  }

  if (bare) return <div className={className}>{body}</div>;
  return (
    <Card as="section" className={`p-5 ${className ?? ''}`}>
      {body}
    </Card>
  );
}
