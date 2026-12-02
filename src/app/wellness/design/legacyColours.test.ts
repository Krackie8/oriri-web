/** No Wellness file still carries a colour from the old palette. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const WELLNESS = resolve(__dirname, '..');
const SRC = resolve(__dirname, '../../..');
const EXTRA = [resolve(SRC, 'app/components/BottomTabBar.tsx')];

const LEGACY = ['#7D6D61', '#B8A291', '#FAF8F5', '#2B2522', '#6B5C51', '#A38D7B', '#5E524A', '#DDD4CD'];

/** Allowed until Task 7 restyles the share card. */
const ALLOWED = ['app/wellness/profile/shareCard.ts'];

/**
 * Files still waiting for their restyle (Tasks 7 and 8). Each task deletes its entries when it lands;
 * Task 8 leaves this empty.
 */
const REMAINING: string[] = [
  // Task 8
  'app/components/BottomTabBar.tsx',
  'app/wellness/WellnessSite.tsx',
  'app/wellness/bestie/MembershipScreen.tsx',
  'app/wellness/pages/PodcastPage.tsx',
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
    const skip = new Set([...ALLOWED, ...REMAINING]);
    const offenders = files
      .filter((p) => !skip.has(rel(p)))
      .flatMap((p) => {
        const text = readFileSync(p, 'utf8').toLowerCase();
        const hits = LEGACY.filter((hex) => text.includes(hex.toLowerCase()));
        return hits.length ? [`${rel(p)}: ${hits.join(', ')}`] : [];
      });
    expect(offenders).toEqual([]);
  });

  it('REMAINING only lists files that still need it', () => {
    const stale = REMAINING.filter((r) => {
      const text = readFileSync(resolve(SRC, r), 'utf8').toLowerCase();
      return !LEGACY.some((hex) => text.includes(hex.toLowerCase()));
    });
    expect(stale).toEqual([]);
  });
});
