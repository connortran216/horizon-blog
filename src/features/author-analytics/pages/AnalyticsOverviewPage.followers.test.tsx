import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { horizonTheme } from '../../../theme/horizon'
import { analyticsOverviewApiFixture } from '../author-analytics.fixtures'
import AnalyticsOverviewPage from './AnalyticsOverviewPage'

const overview = vi.hoisted(() => ({
  state: {
    isLoading: false,
    error: null as unknown,
    data: null as unknown,
    dataFreshThrough: '2026-06-04T09:20:00Z',
    refresh: () => undefined,
  },
}))

vi.mock('../useAnalyticsOverview', () => ({ useAnalyticsOverview: () => overview.state }))
vi.mock('../useBlogMetrics', () => ({
  useBlogMetrics: () => ({ isLoading: false, error: null, data: null, refresh: () => undefined }),
}))

const loaded = (followers?: { total: number; newInRange: number }) => ({
  range: analyticsOverviewApiFixture.data.range,
  summary: {
    views: 1200,
    estimatedUniqueReaders: 830,
    uniqueReadersApproximate: true,
    heartsReceived: 94,
    activeHeartCount: 128,
    shares: 32,
    linkClicks: 180,
    completionRate: 0.42,
    avgActiveReadSeconds: 286,
  },
  trend: [],
  topBlogs: [],
  insights: [],
  dataFreshThrough: '2026-06-04T09:20:00Z',
  uniqueReadersApproximate: true,
  ...(followers ? { followers } : {}),
})

const render = () =>
  renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <MemoryRouter>
        <AnalyticsOverviewPage />
      </MemoryRouter>
    </ChakraProvider>,
  )

beforeEach(() => {
  overview.state.isLoading = false
  overview.state.error = null
})

describe('AnalyticsOverviewPage followers', () => {
  it('shows followers in the header summary once loaded', () => {
    overview.state.data = loaded({ total: 34, newInRange: 5 })

    const markup = render()

    expect(markup).toContain('34 followers')
    expect(markup).toContain('5 followed in this range')
  })

  it('renders the summary as before for an older backend', () => {
    overview.state.data = loaded()

    const markup = render()

    expect(markup).toContain('1,200 views')
    expect(markup).not.toContain('follower')
  })

  it('shows no followers while loading', () => {
    overview.state.isLoading = true
    overview.state.data = loaded({ total: 34, newInRange: 5 })

    expect(render()).not.toContain('34 followers')
  })

  it('shows no followers and the error with retry when analytics is off (503)', () => {
    // Data stays populated: the page must hide it because of the error, not because it is absent.
    overview.state.data = loaded({ total: 34, newInRange: 5 })
    overview.state.error = {
      kind: 'service_unavailable',
      message: 'Analytics is disabled',
      statusCode: 503,
    }

    const markup = render()

    expect(markup).not.toContain('follower')
    expect(markup).not.toContain('followed in this range')
    expect(markup).toContain('view your analytics')
    expect(markup).toMatch(/try[^<]*again|retry/i)
  })
})
