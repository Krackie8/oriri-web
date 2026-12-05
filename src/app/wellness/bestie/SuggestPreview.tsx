/**
 * Dev-only preview of "Know a good spot?" on the fake transport (no sign-in, no network): /plan/suggest-preview.
 * The third send answers with the 3-a-day message. Not part of the production build (App.tsx gates it on import.meta.env.DEV).
 */
import React, { useMemo } from 'react';
import { createBestie } from '../functionClient/bestie';
import { createCore } from '../functionClient/core';
import { createFakeTransport } from '../functionClient/fakeTransport';
import { Screen } from './kit';
import { SuggestSpot } from './SuggestSheet';

export default function SuggestPreview() {
  const bestie = useMemo(() => {
    let n = 0;
    const transport = createFakeTransport({
      'POST /bestie/suggest': () =>
        ++n > 2
          ? { status: 429, json: { success: false, error: "That's 3 for today. Thank you! Send more tomorrow." } }
          : { status: 200, json: { success: true, result: 'thanks' } },
    });
    return createBestie(createCore(transport, async () => 'preview'));
  }, []);
  return (
    <Screen className="pt-24">
      <h2 className="text-[24px] text-wb-ink">Today’s plan</h2>
      <p className="mt-1 text-[15px] text-wb-soft">(Preview: the link sits under the plan for a signed-in Member.)</p>
      <SuggestSpot send={(i) => bestie.suggest(i)} />
    </Screen>
  );
}
