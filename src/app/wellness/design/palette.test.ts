import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTE, contrast } from './palette';

const css = readFileSync(resolve(__dirname, '../../../styles/wellness.css'), 'utf8');

describe('palette', () => {
  it('ink on canvas passes 4.5:1', () => {
    expect(contrast(PALETTE.ink, PALETTE.canvas)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['muted', 'label', 'brown'] as const)('%s passes 4.5:1 on canvas and card', (key) => {
    expect(contrast(PALETTE[key], PALETTE.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PALETTE[key], PALETTE.card)).toBeGreaterThanOrEqual(4.5);
  });

  it('mistInk passes 4.5:1 on mist', () => {
    expect(contrast(PALETTE.mistInk, PALETTE.mist)).toBeGreaterThanOrEqual(4.5);
  });

  it('button text on brown passes 4.5:1', () => {
    expect(contrast('#FFFDF9', PALETTE.brown)).toBeGreaterThanOrEqual(4.5);
  });

  it('contrast of black on white is 21', () => {
    expect(Math.round(contrast('#000000', '#FFFFFF'))).toBe(21);
  });
});

describe('wellness.css tokens', () => {
  it('carries the new token values', () => {
    expect(css).toContain('--color-wb-plum: #6B3F26;');
    expect(css).toContain('--color-wb-paper: #F6F1EA;');
    expect(css).toContain('--color-wb-sage: #8B9C7A;');
  });

  it('does not uppercase headings', () => {
    const rule = css.slice(css.indexOf('.wb-root h1'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).not.toContain('text-transform: uppercase');
  });
});
