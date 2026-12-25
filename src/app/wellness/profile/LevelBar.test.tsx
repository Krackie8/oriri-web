import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LevelBar } from './LevelBar'

describe('LevelBar: how far along a Level is, without a count', () => {
  it('is a bar named for the next Level, with its value', () => {
    const html = renderToStaticMarkup(<LevelBar points={40} nextAt={80} level={6} />)
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('aria-label="Progress to Level 7"')
    expect(html).toContain('aria-valuenow="50"')
    expect(html).toContain('aria-valuemin="0"')
    expect(html).toContain('aria-valuemax="100"')
    expect(html.replace(/<[^>]*>/g, '')).toBe('')
  })
  it('says Top Level at the last one, with no bar to read out', () => {
    const html = renderToStaticMarkup(<LevelBar points={2000} nextAt={null} level={10} />)
    expect(html.replace(/<[^>]*>/g, '')).toBe('Top Level')
    expect(html).not.toContain('progressbar')
  })
})
