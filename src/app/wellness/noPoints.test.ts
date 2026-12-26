/**
 * She is never told about points (spec 2026-12-24, 2026-12-25): they are recorded on the server, and nothing she can
 * read mentions them. Code identifiers and comments are not words, so only strings and JSX text are read.
 */
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const WELLNESS = new URL('./', import.meta.url);
const SERVER = new URL('../../../supabase/functions/server/', import.meta.url);
const NUDGE = new URL('../../../supabase/functions/nudge/', import.meta.url);
/** Where the words she reads are written: why lines, notes, titles, daily lines, messages and pushes. */
const HER_WORDS: [URL, string][] = [
  ...['bestie.ts', 'focusPlan.ts', 'catalogueSeed.ts', 'linesSeed.ts', 'morning.ts', 'join.ts', 'progress.ts', 'reminders.ts', 'game.ts', 'ownActivities.ts', 'activityWords.ts'].map((f): [URL, string] => [SERVER, f]),
  [NUDGE, 'nudge.ts'], [NUDGE, 'index.tsx'],
];
/** The parks' credit on the Privacy page: map points, not hers. */
const MAP_CREDIT = 'Some map points © OpenStreetMap contributors';

/** A call to `console`: what it says goes to the server's log, never to her. */
const isLog = (n: ts.Node) => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.expression.getText() === 'console';

/** Every string and piece of JSX text in a file, with the property it is in the value of, if any. Logs are left out. */
function words(dir: URL, file: string): { text: string; prop: string }[] {
  const source = ts.createSourceFile(file, readFileSync(new URL(file, dir), 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : file.endsWith('.json') ? ts.ScriptKind.JSON : ts.ScriptKind.TS);
  const out: { text: string; prop: string }[] = [];
  const visit = (n: ts.Node, prop: string) => {
    if (isLog(n)) return;
    if (ts.isPropertyAssignment(n)) prop = n.name.getText(source).replace(/['"]/g, '');
    if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n))
      out.push({ text: n.text.replace(/\s+/g, ' ').trim(), prop });
    ts.forEachChild(n, (c) => visit(c, prop));
  };
  visit(source, '');
  return out;
}

const mentionsPoints = ({ text }: { text: string }) => /\bpoints?\b/i.test(text.replace(MAP_CREDIT, ''));

const screens = (readdirSync(WELLNESS, { recursive: true }) as string[])
  .map((f) => f.replace(/\\/g, '/'))
  .filter((f) => /\.(tsx?|json)$/.test(f) && !/\.test\.tsx?$/.test(f));

describe('no talk of points', () => {
  it('on any screen', () => {
    expect(screens.length).toBeGreaterThan(50);
    expect(screens.flatMap((f) => words(WELLNESS, f).filter(mentionsPoints).map((w) => `${f}: ${w.text}`))).toEqual([]);
  });

  it('in an error from the server', () => {
    // index.tsx also holds SQL and the Legacy app; `error` and `message` are what a reply shows her.
    const errors = words(SERVER, 'index.tsx').filter((w) => w.prop === 'error' || w.prop === 'message');
    expect(errors.length).toBeGreaterThan(100);
    expect(errors.filter(mentionsPoints).map((w) => w.text)).toEqual([]);
  });

  it('in anything else the server writes for her: why lines, titles, lines, badges and pushes', () => {
    const found = HER_WORDS.flatMap(([dir, f]) => {
      const all = words(dir, f);
      expect(all.length, f).toBeGreaterThan(0);
      return all.filter(mentionsPoints).map((w) => `${f}: ${w.text}`);
    });
    expect(found).toEqual([]);
  });
});
