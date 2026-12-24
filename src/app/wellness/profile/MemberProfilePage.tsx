/**
 * /profile (#73, redesigned 12-19). A Member sees her Profile card (photo, name or Status, "Blooming in", her
 * numbers and badges, Share), her badges, the spider chart of her Levels (now, over 30 days ago), her Showcase,
 * her Status over time and her settings. Private to her (DEC-003): only what she shares herself leaves the page.
 * Anyone else sees the sign-in page.
 */
import React, { useEffect, useState } from 'react';
import { functionClient, type InviteView, type Profile } from '../functionClient';
import type { Result } from '../functionClient/types';
import type { ProfileOutcome } from '../functionClient';
import GuestProfilePage from '../pages/GuestProfilePage';
import { Card, LoadingScreen, PillButton, PillLink, PillarIcon, Screen } from '../bestie/kit';
import { supabase } from '../../utils/supabase/client';
import { signOutThisDevice } from './signOut';
import { SpiderChart } from './SpiderChart';
import { CHART_AXES, PILLAR_LABEL, levelBarPct, nextTierLine, profileScreen, toNextLine } from './progressView';
import { planLink } from './planLink';
import { YourChoices } from './Choices';
import { ReminderSwitch } from '../reminders/Reminders';
import { InstallCard } from '../reminders/InstallCard';
import { Invite } from './Invite';
import { useProfilePhoto } from './ProfilePhoto';
import { Badges } from './Badges';
import { withNewBadges } from './badgesView';
import { ProfileCard } from './ProfileCard';
import { EditProfileSheet } from './EditProfileSheet';
import { Showcase } from './Showcase';
import { bloomingPillar, cardHeadline, cardStats } from './profileCardView';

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
  const [firstName, setFirstName] = useState(p.firstName ?? null);
  const [editing, setEditing] = useState(false);
  const photo = useProfilePhoto(p.photoUrl, (b) => setBadges((s) => withNewBadges(s, b)));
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
  const head = cardHeadline(firstName, p.status.name);
  const next = nextTierLine(p.nextTier ?? null);
  return (
    <Screen className="pb-16">
      <div className="pt-20">
        <ProfileCard
          photoUrl={photo.url}
          title={head.title}
          status={head.status}
          blooming={bloomingPillar(p.levels, p.levels30)}
          stats={cardStats({ streak: p.streak?.count, badges: badges.length, fullDays: p.fullDays })}
          badges={badges}
          inviteCode={invite?.code}
          onEdit={() => setEditing(true)}
          onAddPhoto={photo.pick}
        />
        {photo.note && !editing && (
          <p role="alert" className="mt-2 text-[14px] text-wb-soft">
            {photo.note}
          </p>
        )}
        <PillLink to={plan.to} className="mt-4 w-full" arrow>
          {plan.label}
        </PillLink>
      </div>

      <Badges badges={badges} className="mt-8" />

      <section className="mt-8" aria-labelledby="wb-levels">
        <h2 id="wb-levels" className="text-[22px] text-wb-ink">
          Your Levels
        </h2>
        <Card className="mt-3 p-4">
          <SpiderChart levels={p.levels} levels30={p.levels30} className="mx-auto block w-full max-w-[250px]" />
          <div className="mt-2 flex items-center justify-center gap-5 text-[13px] text-wb-taupe">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full bg-wb-plum" /> Now
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="inline-block w-4 border-t-[1.5px] border-dashed border-wb-gold" /> 30 days ago
            </span>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-wb-sand pt-4">
            {CHART_AXES.map((pillar) => (
              <li key={pillar}>
                <p className="flex items-center gap-1.5 text-[13px] text-wb-taupe">
                  <PillarIcon pillar={pillar === 'meet_up' ? 'meetup' : pillar} className="h-4 w-4 text-wb-plum" />
                  {PILLAR_LABEL[pillar]}
                </p>
                <p className="mt-0.5 text-[20px] text-wb-ink" style={{ fontFamily: 'var(--font-wb-serif)' }}>
                  Level {p.levels[pillar]}
                </p>
                <div aria-hidden className="mt-1.5 h-1 overflow-hidden rounded-full bg-wb-stone">
                  <span
                    className="wb-meter block h-full rounded-full bg-wb-plum"
                    style={{ '--at': `${levelBarPct(p.points[pillar], p.nextAt[pillar]) - 100}%` } as React.CSSProperties}
                  />
                </div>
                <p className="mt-1 text-[12px] text-wb-taupe">{toNextLine(p.points[pillar], p.nextAt[pillar], p.levels[pillar])}</p>
              </li>
            ))}
          </ul>
        </Card>
        {next && <p className="mt-3 text-[15px] leading-relaxed text-wb-ink">{next}</p>}
        <p className="mt-3 text-[14px] leading-relaxed text-wb-taupe">
          Me Time grows when you write a thought. A massage or a spa visit counts with a tick.
        </p>
        <p className="mt-3 text-[14px] leading-relaxed text-wb-taupe">
          Your Status comes from your Levels. It grows as you complete what Bestie suggests, and it never goes down.
        </p>
      </section>

      <Showcase className="mt-8" />

      {invite && <Invite invite={invite} onChange={setInvite} className="mt-8" />}

      {p.moments.length > 0 && (
        <section className="mt-8" aria-labelledby="wb-moments">
          <h2 id="wb-moments" className="text-[22px] text-wb-ink">
            Your Status over time
          </h2>
          <ul className="mt-2">
            {p.moments.map((m) => (
              <li key={m.at + m.shape + m.tier} className="flex justify-between border-b border-wb-sand py-2.5 text-[15px] text-wb-soft">
                <span>{m.name}</span>
                <span className="text-wb-taupe">{when.format(new Date(m.at))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10" aria-labelledby="wb-settings">
        <h2 id="wb-settings" className="text-[22px] text-wb-ink">
          Settings
        </h2>
        <p className="mt-2 text-[14px] leading-relaxed text-wb-taupe">
          Only you can see this page. Your card goes only where you share it, and it never shows your Levels.
        </p>
        <YourChoices className="mt-6" />
        <InstallCard className="mt-2" />
        <ReminderSwitch className="mt-2" />
        <SignOut onSignedOut={onSignedOut} />
      </section>

      {photo.fileInput}
      {!editing && photo.moment}
      {editing && <EditProfileSheet name={firstName} photo={photo} onName={setFirstName} onClose={() => setEditing(false)} />}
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
