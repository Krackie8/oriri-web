import { describe, expect, it } from 'vitest'
import { REFUSED_HOSTS as ADMIN_REFUSED_HOSTS } from '../admin/catalogueIntake.ts'
import { REFUSED_SITE_HOSTS } from '../../../src/app/wellness/bestie/siteLink.ts'
import { REFUSED_HOSTS, SUGGEST_AREAS, suggestPlace, type SuggestDeps } from './suggest.ts'

const good = { name: 'Studio Nine', website: 'https://studionine.ae/classes', area: 'Dubai Marina', pillar: 'move' }
const user = { id: 'm1' }

function deps(over: Partial<SuggestDeps> = {}): SuggestDeps & { added: unknown[] } {
  const added: unknown[] = []
  const perMember = new Map<string, number>()
  return {
    added,
    isMember: async () => true,
    add: async (a) => {
      added.push(a)
      const n = (perMember.get(a.by) ?? 0) + 1
      perMember.set(a.by, n)
      return n > 3 ? 'tooMany' : 'queued'
    },
    ...over,
  }
}

describe('suggestPlace', () => {
  it('a signed-out visitor and a signed-in non-Member both get 401, and nothing is queued', async () => {
    const d = deps({ isMember: async () => false })
    expect((await suggestPlace(d, null, good)).status).toBe(401)
    expect((await suggestPlace(d, user, good)).status).toBe(401)
    expect(d.added).toHaveLength(0)
  })

  it('a good suggestion says thanks and passes the trimmed fields with route data', async () => {
    const d = deps()
    const r = await suggestPlace(d, user, { ...good, name: '  Studio Nine ' })
    expect(r).toEqual({ status: 200, body: { success: true, result: 'thanks' } })
    expect(d.added).toEqual([{ by: 'm1', name: 'Studio Nine', website: good.website, area: 'Dubai Marina', pillar: 'move' }])
  })

  it('a duplicate answers thanks too, so she never learns what is in the queue', async () => {
    const r = await suggestPlace(deps({ add: async () => 'duplicate' }), user, good)
    expect(r).toEqual({ status: 200, body: { success: true, result: 'thanks' } })
  })

  it('the 4th suggestion in a day gets 429 with the exact copy', async () => {
    const d = deps()
    for (let i = 0; i < 3; i++) expect((await suggestPlace(d, user, good)).status).toBe(200)
    const r = await suggestPlace(d, user, good)
    expect(r.status).toBe(429)
    expect(r.body).toEqual({ success: false, error: "That's 3 for today. Thank you! Send more tomorrow." })
  })

  it.each([
    'https://instagram.com/x', 'https://www.talabat.com/x', 'https://INSTAGRAM.com./x', 'https://m.facebook.com/x',
    'https://linktr.ee/x', 'https://www.deliveroo.ae/menu/x', 'https://noon.com/x', 'https://careemnow.com/x', 'https://tiktok.com/@x',
    'https://wa.me/971500000000', 'https://instagram.com../x', 'https://www.timeoutdubai.com/x', 'https://www.zomato.com/dubai/x',
    'https://www.tripadvisor.com/x', 'https://classpass.com/studios/x', 'https://guide.michelin.com/ae/en/x',
  ])('refuses %s with 400 and never calls intake_add', async (website) => {
    const d = deps()
    const r = await suggestPlace(d, user, { ...good, website })
    expect(r.status).toBe(400)
    expect(typeof r.body.error).toBe('string')
    expect(d.added).toHaveLength(0)
  })

  it.each([
    ['http link', { website: 'http://studionine.ae' }],
    ['no website', { website: '' }],
    ['not a link', { website: 'studionine' }],
    ['credentials in link', { website: 'https://a:b@studionine.ae' }],
    ['IPv4 host', { website: 'https://127.0.0.1/x' }],
    ['IPv4 host in hex', { website: 'https://0x7f.1/' }],
    ['IPv6 host', { website: 'https://[::1]/' }],
    ['localhost', { website: 'https://localhost/' }],
    ['localhost with a dot', { website: 'https://localhost./' }],
    ['a .localhost name', { website: 'https://app.localhost/' }],
    ['dotless host', { website: 'https://studionine/' }],
    ['empty name', { name: '   ' }],
    ['long name', { name: 'x'.repeat(121) }],
    ['unknown area', { area: 'Somewhere else' }],
    ['unknown pillar', { pillar: 'sleep' }],
  ])('refuses %s with 400 and never calls intake_add', async (_n, over) => {
    const d = deps()
    const r = await suggestPlace(d, user, { ...good, ...over })
    expect(r.status).toBe(400)
    expect(d.added).toHaveLength(0)
  })

  it('lower-cases the scheme before it reaches the database', async () => {
    const d = deps()
    const r = await suggestPlace(d, user, { ...good, website: 'HTTPS://StudioNine.ae/Classes' })
    expect(r.status).toBe(200)
    expect(d.added).toEqual([{ by: 'm1', name: 'Studio Nine', website: 'https://StudioNine.ae/Classes', area: 'Dubai Marina', pillar: 'move' }])
  })

  it('refuses a body that is not an object', async () => {
    const d = deps()
    expect((await suggestPlace(d, user, null)).status).toBe(400)
    expect((await suggestPlace(d, user, 'x')).status).toBe(400)
  })

  it('accepts every area on the list and each pillar', async () => {
    expect(SUGGEST_AREAS).toContain('Dubai (other)')
    expect(SUGGEST_AREAS).not.toContain('Somewhere else')
    const d = deps({ add: async () => 'queued' })
    for (const area of SUGGEST_AREAS) expect((await suggestPlace(d, user, { ...good, area })).status).toBe(200)
    for (const pillar of ['move', 'meal', 'mindset', 'meet_up']) expect((await suggestPlace(d, user, { ...good, pillar })).status).toBe(200)
  })
})

describe('REFUSED_HOSTS', () => {
  it('equals the admin function list (the two deploy separately, so this is a copy)', () => {
    expect([...REFUSED_HOSTS]).toEqual([...ADMIN_REFUSED_HOSTS])
  })
  it('the browser form keeps the same list, to refuse before sending', () => {
    expect([...REFUSED_SITE_HOSTS]).toEqual([...REFUSED_HOSTS])
  })
})
