/** The words drawn in the iPhone guide are the words a Member has to find: 14px minimum, as drawn on a phone. */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IOS_STEPS } from './installView';
import { IOS_PICTURES } from './installPictures';

// The guide's room on a 375px phone: Screen px-5 (40), card border (2), card p-5 (40), the list's pl-5 (20).
const ROOM_AT_375 = 375 - 40 - 2 - 40 - 20;

function measure(Picture: () => React.ReactElement) {
  const html = renderToStaticMarkup(<Picture />);
  const svg = html.match(/<svg[^>]*>/)![0];
  const width = Number(svg.match(/\swidth="([\d.]+)"/)![1]);
  const viewBoxWidth = Number(svg.match(/viewBox="[\d.]+ [\d.]+ ([\d.]+) [\d.]+"/)![1]);
  const texts = [...html.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].map(([, attrs, words]) => ({
    words,
    size: Number(attrs.match(/font-size="([\d.]+)"/)?.[1] ?? 0),
  }));
  return { html, width, scale: width / viewBoxWidth, texts };
}

describe('install pictures', () => {
  it('has one picture per step', () => {
    expect(IOS_PICTURES).toHaveLength(IOS_STEPS.length);
  });

  IOS_PICTURES.forEach((Picture, i) => {
    it(`step ${i + 1}: fits a 375px phone at full size, every label at 14px or more`, () => {
      const { html, width, scale, texts } = measure(Picture);
      expect(html).toContain('aria-hidden="true"');
      expect(width).toBeLessThanOrEqual(ROOM_AT_375);
      for (const t of texts) expect({ words: t.words, px: t.size * scale }).toEqual({ words: t.words, px: expect.toSatisfy((px: number) => px >= 14) });
    });
  });

  it('keeps the words to tap as text', () => {
    const all = IOS_PICTURES.map((P) => measure(P).texts.map((t) => t.words)).flat();
    expect(all).toEqual(expect.arrayContaining(['Share', 'View More', 'Add to Home Screen', 'Add']));
  });
});
