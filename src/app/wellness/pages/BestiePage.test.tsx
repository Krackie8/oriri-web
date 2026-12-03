import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// The planner needs the network; a stub is enough to see which route renders it.
vi.mock('../bestie/InputScreen', () => ({ default: () => <p>planner stub</p> }))
// Navigate redirects in an effect, which a server render never runs, so show where it points instead.
vi.mock('react-router-dom', async (orig) => {
  const mod = await orig<typeof import('react-router-dom')>()
  return { ...mod, Navigate: ({ to }: { to: string }) => <p data-to={to}>forward</p> }
})

import BestiePage from './BestiePage'

function at(url: string) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/bestie" element={<BestiePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('BestiePage', () => {
  it('forwards an old event link to Home with the event and the Stepsisters section', () => {
    expect(at('/bestie?event=e1')).toContain('data-to="/?event=e1#stepsisters"')
  })
  it('forwards the old Stepsisters hash to Home', () => {
    expect(at('/bestie#stepsisters')).toContain('data-to="/#stepsisters"')
  })
  it('shows the planner for a plain visit, even with campaign tags', () => {
    expect(at('/bestie?utm_source=x')).toContain('planner stub')
    expect(at('/bestie')).toContain('planner stub')
  })
})
