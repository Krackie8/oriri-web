/**
 * /profile (#73). A Member sees her Profile: the spider chart of her Levels (now, over 30 days ago), her
 * Status and its moments. Private to her (DEC-003): only what she shares herself leaves the page.
 * Anyone else sees the sign-in page.
 */
import React, { useEffect, useState } from 'react';
import { functionClient, type InviteView, type Profile } from '../functionClient';
import type { Result } from '../functionClient/types';
import type { ProfileOutcome } from '../functionClient';
import GuestProfilePage from '../pages/GuestProfilePage';
import { Card, Eyebrow, LoadingScreen, Meter, PillButton, PillLink, PillarIcon, Screen } from '../bestie/kit';
import { supabase } from '../../utils/supabase/client';
import { signOutThisDevice } from './signOut';
import { SpiderChart } from './SpiderChart';
import { ShareStatus } from './ShareStatus';
import { CHART_AXES, PILLAR_LABEL, levelBarPct, profileScreen, toNextLine } from './progressView';
import { planLink } from './planLink';
import { Flame } from 'lucide-react';
import { streakLine } from '../bestie/morningView';
import { YourChoices } from './Choices';
import { ReminderSwitch } from '../reminders/Reminders';
import { InstallCard } from '../reminders/InstallCard';
import { Invite } from './Invite';
import { ProfilePhoto } from './ProfilePhoto';
import { Badges } from './Badges';
import { withNewBadges } from './badgesView';

export default function ProfilePage() {
  const [r, setR] = useState<Result<ProfileOutcome> | null>(null);
  useEffect(() => {
    let live = true;
    functionClient.bestie.profile().then((x) => live && setR(x));
    return () => {
      live = false;
    };
  }, []);
  if (!r) return <LoadingScreen label="Loading your Profile…" />;
  const screen = profileScreen(r);
  if (screen === 'guest') return <GuestProfilePage />;
  if (screen === 'error' || !r.ok || r.data.outcome !== 'profile')
    return <Screen className="pb-20 pt-24 text-center text-[16px] text-wb-soft">Bestie could not load your Profile. Please try again in a moment.</Screen>;
  const signedOut = () => {
    setR({ ok: true, data: { outcome: 'signedOut' } });
    window.scrollTo(0, 0);
    document.body.scrollTop = 0; // the page scrolls on <body>
  };
  return <MemberProfile profile={r.data.profile} onSignedOut={signedOut} />;
}

const when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', year: 'numeric' });

function MemberProfile({ profile: p, onSignedOut }: { profile: Profile; onSignedOut: () => void }) {
  const [invite, setInvite] = useState<InviteView | null>(null);
  const [plan, setPlan] = useState(() => planLink(null));
  // Badges earned here (That's me, from the photo) join the shelf without a reload.
  const [badges, setBadges] = useState(() => p.badges ?? []);
  useEffect(() => {
    let live = true;
    functionClient.bestie.today().then((x) => live && setPlan(planLink(x)));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    let live = true;
    functionClient.member.invite().then((x) => live && x.ok && setInvite(x.data));
    return () => {
      live = false;
    };
  }, []);
  return (
    <Screen className="pb-16">
      <div className="pt-24">
        <Eyebrow>Your Profile</Eyebrow>
        <div className="mt-3 flex items-start justify-between gap-4">
          <h1 className="text-[30px] font-normal leading-[1.1] text-wb-ink">{p.status.name}</h1>
          <ProfilePhoto initial={p.photoUrl} className="shrink-0" onBadges={(b) => setBadges((s) => withNewBadges(s, b))} />
        </div>
        <p className="mt-4 text-[16px] leading-relaxed text-wb-soft">
          Your Status comes from your Levels. It grows as you complete what Bestie suggests, and it never goes down.
        </p>
        {p.streak && (
          <p className="mt-3 flex items-center gap-2 text-[16px] text-wb-ink">
            <Flame className="h-4 w-4 text-wb-plum" strokeWidth={1.6} aria-hidden />
            {streakLine(p.streak)}
          </p>
        )}
        <PillLink to={plan.to} className="mt-6 w-full" arrow>
          {plan.label}
        </PillLink>
      </div>

      <Badges badges={badges} className="mt-6" />

      <Card className="mt-6 p-4">
        <SpiderChart levels={p.levels} levels30={p.levels30} className="mx-auto block w-full max-w-[320px]" />
        <div className="mt-2 flex items-center justify-center gap-5 text-[14px] text-wb-taupe">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-3 w-3 rounded-sm border border-wb-sage bg-[rgba(139,156,122,.45)]" /> Now
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block w-4 border-t border-dashed border-wb-ink" /> 30 days ago
          </span>
        </div>
      </Card>

      <ul className="mt-6 space-y-2">
        {CHART_AXES.map((pillar) => (
          <Card as="li" key={pillar} className="px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5 text-[16px] text-wb-ink">
                <PillarIcon pillar={pillar === 'meet_up' ? 'meetup' : pillar} className="h-5 w-5 text-wb-plum" />
                {PILLAR_LABEL[pillar]} · Level {p.levels[pillar]}
              </span>
              <span className="text-[14px] text-wb-taupe">{toNextLine(p.points[pillar], p.nextAt[pillar], p.levels[pillar])}</span>
            </div>
            <Meter pct={levelBarPct(p.points[pillar], p.nextAt[pillar])} className="mt-2.5 h-1" />
          </Card>
        ))}
      </ul>

      <ShareStatus name={p.status.name} levels={p.levels} code={invite?.code} className="mt-6" />
      {invite && <Invite invite={invite} onChange={setInvite} className="mt-8" />}

      {p.moments.length > 0 && (
        <section className="mt-8" aria-labelledby="wb-moments">
          <h2 id="wb-moments" className="text-[22px] text-wb-ink">
            Your moments
          </h2>
          <ul className="mt-3 space-y-2">
            {p.moments.map((m) => (
              <li key={m.at + m.shape + m.tier} className="flex justify-between border-b border-wb-sand py-2.5 text-[15px] text-wb-soft">
                <span>{m.name}</span>
                <span className="text-wb-taupe">{when.format(new Date(m.at))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-8 text-[14px] leading-relaxed text-wb-taupe">
        Your Levels and Status are private. Other Members only ever see your Met at Oriri badge.
      </p>
      <YourChoices className="mt-10" />
      <InstallCard className="mt-2" />
      <ReminderSwitch className="mt-2" />
      <SignOut onSignedOut={onSignedOut} />
    </Screen>
  );
}

function SignOut({ onSignedOut }: { onSignedOut: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const signOut = async () => {
    setBusy(true);
    setFailed(false);
    if (await signOutThisDevice(supabase.auth)) return onSignedOut();
    setBusy(false);
    setFailed(true);
  };
  return (
    <div className="mt-10 border-t border-wb-sand pt-6">
      <PillButton tone="outline" size="md" disabled={busy} onClick={() => void signOut()}>
        {busy ? 'Signing out…' : 'Sign out'}
      </PillButton>
      {failed && (
        <p role="alert" className="mt-3 text-[15px] text-wb-soft">
          Bestie could not sign you out. Please try again in a moment.
        </p>
      )}
    </div>
  );
}
