/**
 * Dev-only preview of the Catalogue screens on fake data (no sign-in, no network): /admin/catalogue-preview.
 * Built on the fake transport the tests use. Not part of the production build (App.tsx gates it on import.meta.env.DEV).
 */
import React, { useLayoutEffect, useMemo } from 'react'
import { createAdminClient } from '../wellness/functionClient/admin'
import { createCore } from '../wellness/functionClient/core'
import { createFakeTransport, type FakeHandler } from '../wellness/functionClient/fakeTransport'
import CatalogueScreen from './CatalogueScreen'

const ok = (json: unknown): FakeHandler => () => ({ status: 200, json })
const card = (id: string, name: string, source: string, website: string | null) => ({
  success: true,
  data: {
    id, name, status: 'pending', source, areaText: 'Jumeirah', website, listingUrl: null, openingHours: null,
    position: { lat: 25.2, lng: 55.25 }, nearest: { area: 'Jumeirah', short: 'Jumeirah', km: 1.2 },
    activities: [{ itemId: 'i1', title: 'Reformer pilates', status: 'pending', priceMinAed: 90, priceMaxAed: 120, durationMin: 50, priceSource: null }],
    signals: [],
  },
})

function fakeClient() {
  const places = [
    { id: 'p-member', name: 'Quiet Studio', areaText: 'Jumeirah', short: 'Jumeirah', km: 1.2, activities: ['Reformer pilates'], foundAt: '2026-12-05T06:00:00Z', runId: null, suggestedByMember: true },
    { id: 'p-google', name: 'Bayside Yoga', areaText: 'Dubai Marina', short: 'Marina', km: 0.8, activities: ['Yoga'], foundAt: '2026-12-05T06:00:00Z', runId: null, suggestedByMember: false },
  ]
  let slugs = [
    { slug: 'yoga', title: 'Yoga class', on: true, removed30d: 1, trusted30d: 8 },
    { slug: 'massage', title: 'Massage', on: false, removed30d: 0, trusted30d: 0 },
  ]
  let trusted = [
    { placeId: 't1', name: 'Palm Flow', area: 'Jumeirah', slug: 'yoga', priceMinAed: 80, priceMaxAed: 100, approvedAt: '2026-12-04T06:00:00Z' },
  ]
  const idea = (activity: string, phrase: string, pillar: string, times: number, withSomeone: number, areas: { area: string; times: number }[]) =>
    ({ activity, phrase, pillar, times, withSomeone, areas, decision: null as 'use' | 'no' | null })
  const ideas = [
    idea('padel', 'Play padel', 'move', 6, 5, [{ area: 'JLT', times: 3 }, { area: 'Al Quoz', times: 2 }]),
    idea('pottery', 'Make pottery', 'mindset', 2, 0, [{ area: 'Al Quoz', times: 1 }]),
    idea('beach', 'Spend time at the beach', 'meet_up', 1, 1, []),
  ]
  const decide = (n: number): FakeHandler => (req) => {
    ideas[n].decision = (req.body as { decision: 'use' | 'no' | null }).decision
    return { status: 200, json: { ok: true } }
  }
  const fake = createFakeTransport({
    'GET /catalogue/ideas': () => ({ status: 200, json: { data: { ideas, missed: 3, entries: 14 } } }),
    'POST /catalogue/ideas/padel/move': decide(0),
    'POST /catalogue/ideas/pottery/mindset': decide(1),
    'POST /catalogue/ideas/beach/meet_up': decide(2),
    'GET /catalogue/review': ok({ data: { total: 2, places, activities: [], events: [], content: [], runs: [] } }),
    'GET /catalogue/runs/latest': ok({ data: null }),
    'GET /catalogue/places/p-member': ok(card('p-member', 'Quiet Studio', 'manual', 'https://quietstudio.example/')),
    'GET /catalogue/places/p-google': ok(card('p-google', 'Bayside Yoga', 'google', 'https://bayside.example/')),
    'GET /catalogue/places/p-google/live': ok({ data: { state: 'notConnected' } }),
    'POST /catalogue/intake': (req) => ({ status: 200, json: { result: /duplicate/.test(String((req.body as { website?: string }).website)) ? 'duplicate' : 'queued' } }),
    'GET /catalogue/intake': ok({
      counts: [{ route: 'ren', state: 'queued', n: 1 }, { route: 'member', state: 'queued', n: 2 }],
      recent: [{ intakeId: 'k1', route: 'ren', name: null, website: 'https://newplace.example/', state: 'queued', outcome: null, createdAt: '2026-12-05T08:00:00Z' }],
    }),
    'GET /catalogue/trusted?days=7': () => ({ status: 200, json: { places: trusted } }),
    'POST /catalogue/places/t1/remove': () => {
      trusted = []
      return { status: 200, json: { result: 'removed' } }
    },
    'GET /catalogue/trusted-slugs': () => ({ status: 200, json: { slugs } }),
    'POST /catalogue/trusted-slugs/yoga': (req) => {
      slugs = slugs.map((s) => (s.slug === 'yoga' ? { ...s, on: (req.body as { on: boolean }).on } : s))
      return { status: 200, json: { ok: true } }
    },
    'POST /catalogue/trusted-slugs/massage': (req) => {
      slugs = slugs.map((s) => (s.slug === 'massage' ? { ...s, on: (req.body as { on: boolean }).on } : s))
      return { status: 200, json: { ok: true } }
    },
  })
  return createAdminClient(createCore(fake, async () => 'preview-token'))
}

export default function CataloguePreview() {
  const client = useMemo(fakeClient, [])
  useLayoutEffect(() => {
    document.documentElement.classList.add('wb-site')
    return () => document.documentElement.classList.remove('wb-site')
  }, [])
  return (
    <div className="wb-root min-h-screen bg-wb-paper text-wb-ink">
      <div className="mx-auto max-w-3xl px-6 py-8 sm:py-12">
        <CatalogueScreen currentGen={() => 0} client={client} />
      </div>
    </div>
  )
}
