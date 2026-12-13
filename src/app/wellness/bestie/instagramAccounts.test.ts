/** DEC-057: Follow links go to Oriri's account; Ren's own stays beside her words. The strip never loads from Meta. */
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { INSTAGRAM_URL, REN_INSTAGRAM_URL } from '../analytics/config'

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const home = read('./HomeScreen.tsx')
const strip = read('./InstagramStrip.tsx')

it('keeps the two accounts apart', () => {
  expect(INSTAGRAM_URL).toBe('https://instagram.com/bestie.oriri')
  expect(REN_INSTAGRAM_URL).toBe('https://instagram.com/itsbyrenee')
  expect(home).toMatch(/location="home_ren" account="ren"/)
  expect(strip).not.toMatch(/REN_INSTAGRAM/)
})
it('the strip uses our own images, with no embed or outside script', () => {
  expect(strip).not.toMatch(/<iframe|<script|embed\.js|cdninstagram/)
  expect(strip.match(/assets\/instagram\//g)).toHaveLength(3)
})
it('sits after the meetups and before the closing band', () => {
  expect(home).toMatch(/<Stepsisters [^>]*>\s*<InstagramStrip \/>\s*<PlumBand \/>/)
})
