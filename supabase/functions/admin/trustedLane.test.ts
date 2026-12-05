import { describe, expect, it } from 'vitest'
import { hostOf, trustedEligible, type LaneInput } from './trustedLane'

const TRUSTED = new Set(['yoga', 'sauna'])
const perfect = (over: Partial<LaneInput> = {}): LaneInput => ({
  route: 'overture',
  overtureConfidence: 0.7,
  slugs: ['yoga'],
  trustedSlugs: TRUSTED,
  activities: [{ priceMinAed: 80, priceMaxAed: 160, priceSource: 'https://www.calmyoga.ae/prices' }],
  website: 'https://calmyoga.ae',
  googleMatched: true,
  ...over,
})

describe('trustedEligible', () => {
  it('is true for an Overture find at 0.7 with one trusted slug, a price on its own site within 2x, and a Google match', () => {
    expect(trustedEligible(perfect())).toBe(true)
  })
  it("is true for Ren's route, whatever the confidence", () => {
    expect(trustedEligible(perfect({ route: 'ren', overtureConfidence: null }))).toBe(true)
  })

  it('is false for an Overture find under 0.7', () => {
    expect(trustedEligible(perfect({ overtureConfidence: 0.69 }))).toBe(false)
  })
  it('is false for an Overture find with no confidence', () => {
    expect(trustedEligible(perfect({ overtureConfidence: null }))).toBe(false)
  })
  it('is false for a find not from the queue', () => {
    expect(trustedEligible(perfect({ route: null }))).toBe(false)
  })
  it('is false for a Member suggestion that is otherwise perfect', () => {
    expect(trustedEligible(perfect({ route: 'member', overtureConfidence: 1 }))).toBe(false)
  })
  it('is false with two slugs, even both trusted', () => {
    expect(trustedEligible(perfect({
      slugs: ['yoga', 'sauna'],
      activities: [
        { priceMinAed: 80, priceMaxAed: 160, priceSource: 'https://calmyoga.ae/p' },
        { priceMinAed: 80, priceMaxAed: 160, priceSource: 'https://calmyoga.ae/p' },
      ],
    }))).toBe(false)
  })
  it('is false with no slug', () => {
    expect(trustedEligible(perfect({ slugs: [] }))).toBe(false)
  })
  it('is false for a slug that is not trusted (a meal)', () => {
    expect(trustedEligible(perfect({ slugs: ['bowl'] }))).toBe(false)
  })
  it("is false when the price was read off another host than the venue's site", () => {
    expect(trustedEligible(perfect({ activities: [{ priceMinAed: 80, priceMaxAed: 160, priceSource: 'https://fresha.com/calm' }] }))).toBe(false)
  })
  it('is false with no website', () => {
    expect(trustedEligible(perfect({ website: undefined }))).toBe(false)
  })
  it('is false when the top price is over twice the lowest', () => {
    expect(trustedEligible(perfect({ activities: [{ priceMinAed: 80, priceMaxAed: 161, priceSource: 'https://calmyoga.ae/p' }] }))).toBe(false)
  })
  it('is false when the lowest price is 0', () => {
    expect(trustedEligible(perfect({ activities: [{ priceMinAed: 0, priceMaxAed: 0, priceSource: 'https://calmyoga.ae/p' }] }))).toBe(false)
  })
  it('is false with no Google match', () => {
    expect(trustedEligible(perfect({ googleMatched: false }))).toBe(false)
  })
})

describe('hostOf (the SQL rule: lower(substring(website from ^https?://(?:www\\.)?([^/:?#]+))))', () => {
  it.each([
    ['https://calmyoga.ae', 'calmyoga.ae'],
    ['http://calmyoga.ae', 'calmyoga.ae'],
    ['https://www.calmyoga.ae/prices', 'calmyoga.ae'],
    ['HTTPS://WWW.CalmYoga.AE/Prices', 'calmyoga.ae'],
    ['https://calmyoga.ae:8443/x', 'calmyoga.ae'],
    ['https://calmyoga.ae?x=1', 'calmyoga.ae'],
    ['https://calmyoga.ae#top', 'calmyoga.ae'],
    ['https://book.calmyoga.ae/a/b', 'book.calmyoga.ae'],
    ['https://www2.calmyoga.ae', 'www2.calmyoga.ae'],
    ['https://www./', 'www.'],
  ])('%s is %s', (url, host) => {
    expect(hostOf(url)).toBe(host)
  })
  it.each([['ftp://calmyoga.ae'], ['calmyoga.ae'], [''], ['https://'], [null], [undefined]])('%j has no host', (url) => {
    expect(hostOf(url)).toBeNull()
  })
})
