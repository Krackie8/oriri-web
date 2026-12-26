import React from 'react';
import { Eyebrow } from '../components/ui';
import { SITE_CONFIG } from '../analytics/config';

/** The parks' map points come from OpenStreetMap, which asks for this credit. */
const OSM_CREDIT = (
  <a className="text-wb-ink underline underline-offset-4" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
    Some map points © OpenStreetMap contributors
  </a>
);

const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: 'What we collect',
    body: (
      <>
        <p>
          <strong className="font-medium text-wb-ink">If you signed up for a free day or our earlier waitlist</strong>, before Joining replaced
          them: we keep your email address, your consent, the answers you gave (energy, goals, time, budget, area)
          and the plan we made, so we can email you about Wellness Bestie. We also keep where you came
          from (for example an Instagram or WhatsApp link, recorded as UTM tags), the page you first landed on, and the time you signed up. If you
          used our earlier waitlist form, we also keep the first name, home area, age group and workouts you gave us then.
        </p>
        <p>
          <strong className="font-medium text-wb-ink">When you become a Member</strong>, you confirm you are 18 or older, pick your home area, and can
          add your Instagram handle. You agree to our terms and this notice. We record each choice you make, with the date. We keep your Check-ins
          (energy, time, budget, area and the Pillars you pick) and the plans Bestie makes from them, because that is the service itself. We keep
          the area, never where exactly you are. If you tell Bestie where you went, we keep that too.
        </p>
        <p>
          <strong className="font-medium text-wb-ink">If you tick “Make Bestie mine”</strong>, you let Bestie:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>learn from what you accept, skip and complete, to suggest things you’ll love.</li>
          <li>learn from what you add, without your name, to make Bestie better for everyone.</li>
        </ul>
        <p>You can switch it off any time in your Profile.</p>
        <p>
          <strong className="font-medium text-wb-ink">Your morning reminder</strong> is asked separately, after your first Check-in. If you say
          yes on a phone or computer, we keep the delivery address its browser gives us for notifications, and send one at 7:30 am through the
          notification service that browser uses, on days you have not checked in yet. After 7 days without a Check-in we send one last note,
          then nothing until you check in again. You can switch it off any time in your Profile or in your browser’s settings. We delete that
          address when you switch it off in your Profile, or when the notification service tells us it no longer works.
        </p>
        <p>
          <strong className="font-medium text-wb-ink">Oriri news by email</strong> (news, events and offers) is asked separately, once, after you
          finish a whole Day plan. Nothing is sent unless you say yes. You can switch it off any time in your Profile.
        </p>
        <p>
          <strong className="font-medium text-wb-ink">Your Profile card</strong> can show a photo of you and the first name you want Bestie to
          call you. Both are optional, only you can see them, and you can change or remove them any time in your Profile. We keep your photo
          in private storage with its location and camera details removed. When you share your card, your phone makes the picture and you choose
          where it goes; we do not post it anywhere.
        </p>
        <p>
          <strong className="font-medium text-wb-ink">If a friend invited you</strong>, we keep a note that she did, so she can see how many friends
          have joined through her link. She only ever sees a number, never your name. If either of you deletes your account, the note goes too.
        </p>
        <p>
          <strong className="font-medium text-wb-ink">If you suggest a place</strong> from “Know a good spot?”, we keep its name, website, area and what it is for,
          with who sent it. If you suggest a place, we use it only to add places to Oriri.
        </p>
        <p>
          <strong className="font-medium text-wb-ink">If you have not joined</strong>, your checklist is saved on your own phone or computer, not with us. Once you
          join, we keep what you tick, how it felt, and any thoughts and photos you add.
        </p>
        <p>
          <strong className="font-medium text-wb-ink">If you accept analytics cookies:</strong> Google Analytics 4 and Microsoft Clarity record
          how the site is used, such as pages viewed, buttons tapped, how far you scroll, and anonymised session recordings and heatmaps.
          Clarity masks what you type into forms. We never send your name, email or Instagram handle to these tools.
        </p>
      </>
    ),
  },
  {
    title: 'Why',
    body: (
      <p>
        To send your plan, email you about Wellness Bestie,
        and to understand which channels bring people here so we can make the site simpler. We do not sell your data or use it for advertising.
      </p>
    ),
  },
  {
    title: 'Cookies and consent',
    body: (
      <p>
        Analytics only load after you tap Accept. If you decline, nothing is loaded. To remember where you came from until you apply, the
        site keeps the link's UTM tags in your browser's own storage for up to 30 days. They only leave your device inside a form
        you choose to send.
      </p>
    ),
  },
  {
    title: 'Where it is stored',
    body: (
      <p>
        Your data is stored securely outside the UAE, with a trusted cloud provider. Only the ORIRI team can access it.
        Analytics data is processed by Google and Microsoft under their own privacy terms.
      </p>
    ),
  },
  {
    title: 'Where places come from',
    body: (
      <>
        <p>
          Venue data: Overture Maps Foundation
        </p>
        <p>{OSM_CREDIT}</p>
      </>
    ),
  },
  {
    title: 'How long',
    body: <p>We keep earlier free-day and waitlist sign-ups for up to 12 months, then delete them, unless you Join.</p>,
  },
  {
    title: 'Your choices',
    body: (
      <p>
        You can ask to see, correct or delete your data at any time by emailing{' '}
        <a className="text-wb-ink underline underline-offset-4" href={`mailto:${SITE_CONFIG.CONTACT_EMAIL}`}>
          {SITE_CONFIG.CONTACT_EMAIL}
        </a>
        , or by replying on WhatsApp. You can change your cookie choice whenever you like.
      </p>
    ),
  },
];

export default function PrivacyPage({ onCookieSettings }: { onCookieSettings: () => void }) {
  return (
    <section className="mx-auto max-w-[760px] px-5 pb-24 pt-28 md:px-10 md:pt-40">
      <Eyebrow>Privacy</Eyebrow>
      <h1 className="mt-6 text-[44px] sm:text-[60px]">Your data, kept simple.</h1>
      <p className="mt-6 text-[18px] leading-relaxed text-wb-soft">What we collect on oriri.me, and why. Short, as promised.</p>

      <div className="mt-14 border-t border-wb-ink/12">
        {SECTIONS.map((s) => (
          <div key={s.title} className="grid gap-3 border-b border-wb-ink/12 py-8 sm:grid-cols-[12rem_1fr] sm:gap-8">
            <h2 className="text-[24px]">{s.title}</h2>
            <div className="space-y-4 text-[16px] leading-[1.7] text-wb-soft">{s.body}</div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={onCookieSettings}
        className="mt-10 inline-flex h-12 items-center rounded-full border border-wb-ink/20 px-6 text-[15px] text-wb-ink transition-colors hover:border-wb-ink/50"
      >
        Change cookie settings
      </button>
      <p className="mt-8 text-[14px] text-wb-taupe">
        Place data © Overture Maps Foundation (CDLA-Permissive-2.0); includes data © Foursquare Labs (Apache-2.0). {OSM_CREDIT}.
      </p>
      <p className="mt-3 text-[14px] text-wb-taupe">ORIRI · Dubai, United Arab Emirates</p>
    </section>
  );
}
