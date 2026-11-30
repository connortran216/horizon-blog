// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import { isImportReport, toImportReport } from '../import.logic'
import type { ImportReport } from '../import.types'
import { ImportReportNotice } from './ImportReportNotice'

const report = (patch: Partial<ImportReport> = {}): ImportReport => ({
  postId: 41,
  sourceLabel: 'dev.to',
  skipped: [],
  skippedCount: 0,
  importedCount: 3,
  ...patch,
})

const render = (value: ImportReport, onDismiss = vi.fn()) =>
  renderToStaticMarkup(
    <ChakraProvider theme={theme}>
      <ImportReportNotice report={value} onDismiss={onDismiss} />
    </ChakraProvider>,
  )

describe('ImportReportNotice', () => {
  it('lists skipped images with their reasons', () => {
    const markup = render(
      report({
        skipped: [
          { sourceUrl: 'https://cdn.example.com/a.png', reason: 'blocked' },
          { sourceUrl: 'https://cdn.example.com/b.png', reason: 'too_large' },
          { sourceUrl: 'https://cdn.example.com/c.png', reason: 'unknown' },
        ],
        skippedCount: 3,
      }),
    )

    expect(markup).toContain('3 images couldn&#x27;t be brought over. Upload them again')
    expect(markup).toContain('Imported as a draft from dev.to')
    expect(markup.match(/<li/g)).toHaveLength(3)
    expect(markup).toContain('The address isn&#x27;t allowed.')
    expect(markup).toContain('It is larger than 10 MB.')
    expect(markup).toContain('It couldn&#x27;t be imported.')
    expect(markup).toContain('Dismiss')
  })

  it('renders a source address as text, never a link or image', () => {
    const hostile = 'https://evil.example.com/"><img src=x onerror=alert(1)><a href="javascript:1">'
    const markup = render(
      report({ skipped: [{ sourceUrl: hostile, reason: 'blocked' }], skippedCount: 1 }),
    )

    expect(markup).not.toMatch(/<(a|img)[\s>]/)
    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })

  it('isolates a long or hostile source name in the headline', () => {
    const long = 'a'.repeat(250)
    const markup = render(report({ sourceLabel: long }))

    expect(markup).toContain(`<bdi>${long}</bdi>`)

    const cleaned = toImportReport(
      { post: { id: 5 } as never, images: [] },
      '\u202Efdp.md\n' + 'b'.repeat(400),
    )
    expect(cleaned.sourceLabel).not.toMatch(/[\u202e\n]/)
    expect(cleaned.sourceLabel.length).toBeLessThanOrEqual(300)
    expect(isImportReport(cleaned)).toBe(true)
    expect(isImportReport(report({ sourceLabel: '\u202Eevil.md' }))).toBe(false)
    expect(isImportReport(report({ sourceLabel: 'c'.repeat(301) }))).toBe(false)
  })

  it('says only "Imported as a draft" when nothing was skipped', () => {
    const markup = render(report())

    expect(markup).toContain('Imported as a draft from dev.to')
    expect(markup).not.toContain('<ul')
    expect(markup).not.toContain('brought over')
  })

  it('says how many more were skipped than listed', () => {
    const skipped = Array.from({ length: 20 }, (_, index) => ({
      sourceUrl: `https://x.test/${index}.png`,
      reason: 'blocked',
    }))
    const markup = render(report({ skipped, skippedCount: 27 }))

    expect(markup.match(/<li/g)).toHaveLength(20)
    expect(markup).toContain('27 images couldn&#x27;t be brought over')
    expect(markup).toContain('And 7 more.')
  })

  it('is a named region and calls onDismiss from its button', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
        }) as unknown as MediaQueryList,
    )
    const onDismiss = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () =>
      root.render(
        <ChakraProvider theme={theme}>
          <ImportReportNotice report={report()} onDismiss={onDismiss} />
        </ChakraProvider>,
      ),
    )

    const region = container.querySelector('[role="region"]')
    expect(region?.getAttribute('aria-label')).toBe('Imported as a draft from dev.to')
    await act(async () => container.querySelector('button')?.click())
    expect(onDismiss).toHaveBeenCalledTimes(1)

    act(() => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })
})
