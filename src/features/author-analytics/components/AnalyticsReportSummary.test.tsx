import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { horizonTheme } from '../../../theme/horizon'
import AnalyticsReportSummary from './AnalyticsReportSummary'

const summary = {
  views: 1200,
  estimatedUniqueReaders: 830,
  uniqueReadersApproximate: true,
  heartsReceived: 94,
  activeHeartCount: 128,
  shares: 32,
  linkClicks: 180,
  completionRate: 0.42,
  avgActiveReadSeconds: 286,
}

const render = (followers?: { total: number; newInRange: number }) =>
  renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <AnalyticsReportSummary summary={summary} followers={followers} />
    </ChakraProvider>,
  )

const items = (markup: string) =>
  Array.from(markup.matchAll(/<li[^>]*>(.*?)<\/li>/g)).map((match) =>
    match[1].replace(/<[^>]+>/g, '').replace(/^·/, ''),
  )

describe('AnalyticsReportSummary followers', () => {
  it('appends followers and new followers', () => {
    const list = items(render({ total: 1204, newInRange: 12 }))

    expect(list).toHaveLength(6)
    expect(list.slice(-2)).toEqual(['1,204 followers', '12 followed in this range'])
    expect(render({ total: 1204, newInRange: 12 })).toContain('aria-label="Range summary"')
  })

  it("uses the singular for one follower and keeps 'followed in this range' for one", () => {
    expect(items(render({ total: 1, newInRange: 1 })).slice(-2)).toEqual([
      '1 follower',
      '1 followed in this range',
    ])
    expect(items(render({ total: 0, newInRange: 0 })).slice(-2)).toEqual([
      '0 followers',
      '0 followed in this range',
    ])
  })

  it("renders today's four items when followers are absent", () => {
    const markup = render()

    expect(items(markup)).toHaveLength(4)
    expect(markup).not.toContain('follower')
  })
})
