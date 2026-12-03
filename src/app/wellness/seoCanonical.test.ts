import { describe, it, expect } from 'vitest'
import seo from './seo.json'

type Page = { index: boolean; canonical?: string }
const pages = seo.pages as Record<string, Page>

describe('seo canonicals', () => {
  it('points the check-in page at the Bestie tab, which shows the same screen', () => {
    expect(pages['/plan/inputs'].canonical).toBe('/bestie')
  })

  it('only points at an indexed page that has no canonical of its own', () => {
    for (const [path, page] of Object.entries(pages)) {
      if (!page.canonical) continue
      const target = pages[page.canonical]
      expect(target, `${path} → ${page.canonical}`).toBeDefined()
      expect(target.index).toBe(true)
      expect(target.canonical).toBeUndefined()
    }
  })
})
