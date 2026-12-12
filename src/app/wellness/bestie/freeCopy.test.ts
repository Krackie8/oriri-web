/** DEC-054: the home page says "free" once, as "Free for early Members", and never claims a deadline. */
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const home = readFileSync(new URL('./HomeScreen.tsx', import.meta.url), 'utf8')
const seo = JSON.parse(readFileSync(new URL('../seo.json', import.meta.url), 'utf8'))

it('says it once, and the buttons just say "Plan my day"', () => {
  expect(home.split('Free for early Members').length - 1).toBe(1)
  expect(home.match(/Plan my day/g)!.length).toBeGreaterThanOrEqual(5)
  expect(home).not.toMatch(/Plan my day, free|free to join|every day\s*<\/h2>|free wellness planner/i)
})
it('no "limited time": there is no end date', () => {
  expect(home + JSON.stringify(seo)).not.toMatch(/limited time|for now only|ends soon/i)
})
