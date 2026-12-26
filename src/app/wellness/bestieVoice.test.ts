/** Bestie is her companion: what the app says to her never carries Ren's name (Khairul, 2026-12-25). */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const FILES = [
  'src/app/wellness/bestie/MorningCard.tsx',
  'src/app/wellness/bestie/OwnActivities.tsx',
  'src/app/wellness/bestie/suggestForm.ts',
  'src/app/wellness/bestie/SuggestSheet.tsx',
  'src/app/wellness/reminders/installView.ts',
  'src/app/wellness/reminders/reminderView.ts',
  'src/app/wellness/reminders/Reminders.tsx',
  'supabase/functions/nudge/nudge.ts',
]
/** The code without its comments. */
const code = (file: string) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe("Bestie's messages", () => {
  it.each(FILES)('%s never names Ren', (file) => {
    expect(code(file).length).toBeGreaterThan(200)
    expect(code(file)).not.toMatch(/\bRen(ee)?\b/)
  })
})
