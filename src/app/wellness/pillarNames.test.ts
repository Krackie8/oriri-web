/**
 * The Pillars are read as Move, Meal, Me Time and Meet. No screen may still say Mindset or Meet up.
 * Stored keys (mindset, meet_up, meetup) and ordinary English (meet-up, meetups) are fine.
 */
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('../', import.meta.url);

/** Saved place categories, matched against stored places. Only as a bare value, never as words she reads. */
const CATEGORIES = ['Mindset', 'Meetup', 'Meet up'];
/** Older screens outside the two folders that also show Pillar names. */
const ALSO = ['components/HomeScreen.tsx', 'components/admin/WellnessGuideManagement.tsx', 'utils/wellnessApi.ts'];
const STORED: Record<string, string[]> = Object.fromEntries(['wellness/bestie/HomeScreen.tsx', ...ALSO].map((f) => [f, CATEGORIES]));
/** Properties whose value is shown to her. */
const SHOWN = ['title', 'label', 'name', 'pillar', 'covers', 'l'];

const files = ['wellness', 'admin'].flatMap((dir) =>
  (readdirSync(new URL(`${dir}/`, ROOT), { recursive: true }) as string[])
    .map((f) => `${dir}/${f.replace(/\\/g, '/')}`)
    .filter((f) => /\.(tsx?|json)$/.test(f) && !/\.test\.tsx?$/.test(f)),
).concat(ALSO);

/** Every string and piece of JSX text in a file, with the property it is the value of, if any. */
function words(file: string): { text: string; prop: string }[] {
  const source = ts.createSourceFile(file, readFileSync(new URL(file, ROOT), 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : file.endsWith('.json') ? ts.ScriptKind.JSON : ts.ScriptKind.TS);
  const out: { text: string; prop: string }[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) {
      const p = n.parent;
      out.push({ text: n.text, prop: ts.isPropertyAssignment(p) && p.initializer === n ? p.name.getText(source).replace(/['"]/g, '') : '' });
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return out;
}

const oldName = (file: string, { text, prop }: { text: string; prop: string }): boolean => {
  if (STORED[file]?.includes(text) && !SHOWN.includes(prop)) return false;
  if (/\bMindset\b|\bMeet ?up\b/.test(text)) return true;
  // The lower-case key is fine on its own; in a sentence, or as a label, it is a word she reads.
  return /\bmindset\b/.test(text) && (/\s/.test(text.trim()) || ['title', 'label', 'name', 'l'].includes(prop));
};

describe('Pillar names', () => {
  it('reads the source', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('never shows Mindset or Meet up', () => {
    const found = files.flatMap((f) => words(f).filter((w) => oldName(f, w)).map((w) => `${f}: ${w.text.trim()}`));
    expect(found).toEqual([]);
  });
});
