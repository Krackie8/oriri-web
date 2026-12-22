import { Eyebrow } from '../components/ui';
import { HOW_BODY, HOW_TITLE } from '../bestie/placesCopy';

/** The public page behind "Read more" on a plan card: the same words as the sheet, so both say one thing. */
export default function HowBestiePicksPlacesPage() {
  return (
    <section className="mx-auto max-w-[760px] px-5 pb-24 pt-28 md:px-10 md:pt-40">
      <Eyebrow>Places</Eyebrow>
      <h1 className="mt-6 text-[44px] sm:text-[60px]">{HOW_TITLE}</h1>
      <div className="mt-10 space-y-4 text-[18px] leading-relaxed text-wb-soft">
        {HOW_BODY.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  );
}
