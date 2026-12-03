/** No Wellness file still carries a colour from the old palette. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const WELLNESS = resolve(__dirname, '..');
const SRC = resolve(__dirname, '../../..');
const EXTRA = [resolve(SRC, 'app/components/BottomTabBar.tsx')];

const LEGACY = [
  '#7D6D61', '#B8A291', '#FAF8F5', '#2B2522', '#6B5C51', '#A38D7B', '#5E524A', '#DDD4CD',
  '#4A2F24', '#8A6E5C', '#CDB49C', '#D9C4B0', '#EAE4DE', '#F1EEEA', '#EAE5DF',
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });
}

const rel = (p: string) => relative(SRC, p).replace(/\\/g, '/');
const files = [...walk(WELLNESS), ...EXTRA].filter((p) => !p.endsWith('legacyColours.test.ts'));

describe('legacy colours', () => {
  it('finds the Wellness files', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it('no Wellness file uses an old palette hex', () => {
    const offenders = files
      .flatMap((p) => {
        const text = readFileSync(p, 'utf8').toLowerCase();
        const hits = LEGACY.filter((hex) => text.includes(hex.toLowerCase()));
        return hits.length ? [`${rel(p)}: ${hits.join(', ')}`] : [];
      });
    expect(offenders).toEqual([]);
  });

  it('no Wellness file uses the faint gold focus ring', () => {
    const offenders = files.filter((p) => readFileSync(p, 'utf8').includes('ring-wb-gold')).map(rel);
    expect(offenders).toEqual([]);
  });

  it('no Wellness file carries the old hover brown', () => {
    const offenders = files.filter((p) => readFileSync(p, 'utf8').toLowerCase().includes('#5a3420')).map(rel);
    expect(offenders).toEqual([]);
  });
});
