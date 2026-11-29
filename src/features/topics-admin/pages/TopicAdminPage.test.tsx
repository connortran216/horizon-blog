import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { AdminTopic } from '../topics-admin.types'
import TopicAdminPage from './TopicAdminPage'

const state = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))

vi.mock('../useTopicAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../useTopicAdmin')>()),
  useTopicAdmin: () => state.value,
}))

const topic = (id: number, name: string, extra: Partial<AdminTopic> = {}): AdminTopic => ({
  id,
  slug: name.toLowerCase(),
  name,
  description: `${name} description`,
  hidden: false,
  post_count: 0,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  ...extra,
})

const IDLE = {
  topics: [] as AdminTopic[],
  loading: false,
  listError: null,
  listDenied: false,
  reload: vi.fn(),
  reloading: false,
  pending: {},
  errors: {},
  notice: null,
  clearError: vi.fn(),
  clearNotice: vi.fn(),
  createTopic: vi.fn(),
  updateTopic: vi.fn(),
  setHidden: vi.fn(),
}

const render = () =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ChakraProvider theme={theme}>
        <TopicAdminPage />
      </ChakraProvider>
    </MemoryRouter>,
  )

describe('the topic admin page', () => {
  beforeEach(() => {
    state.value = { ...IDLE }
  })

  it('shows the loading surface', () => {
    state.value = { ...IDLE, loading: true }
    expect(render()).toContain('topics')
    expect(render()).toContain('role="status"')
    expect(render()).not.toContain('Add a topic')
  })

  it('shows PermissionState on a 403', () => {
    state.value = { ...IDLE, listError: 'x', listDenied: true }
    const html = render()
    expect(html).toContain('manage topics')
    expect(html).not.toContain('Try to load the topics again')
    expect(html).not.toContain('Add a topic')
  })

  it('shows an error with a retry on any other failure', () => {
    state.value = { ...IDLE, listError: 'The topics could not be loaded.', listDenied: false }
    const html = render()
    expect(html).toContain('We could not load the topics.')
    expect(html).toContain('Try to load the topics again')
  })

  it('shows the empty state above the add form', () => {
    const html = render()
    expect(html).toContain('Add the first topic below.')
    expect(html.indexOf('Add the first topic below.')).toBeLessThan(html.indexOf('Add a topic'))
    expect(html).toContain('Add topic')
  })

  it('lists hidden and visible topics with address, count and badge', () => {
    state.value = {
      ...IDLE,
      topics: [
        topic(1, 'AI', { post_count: 12 }),
        topic(2, 'Design', { hidden: true, post_count: 0 }),
      ],
    }
    const html = render()
    expect(html).toContain('All topics')
    expect(html).toContain('/topics/ai')
    expect(html).toContain('/topics/design')
    expect(html).toContain('>12<')
    expect(html).toContain('>0<')
    expect(html).toContain('Visible')
    expect(html).toContain('Hidden')
    expect(html).toContain('>Hide<')
    expect(html).toContain('>Show<')
  })

  it('names each row action after its topic', () => {
    state.value = { ...IDLE, topics: [topic(1, 'AI'), topic(2, 'Design', { hidden: true })] }
    const html = render()
    expect(html).toContain('aria-label="Edit AI"')
    expect(html).toContain('aria-label="Hide AI"')
    expect(html).toContain('aria-label="Edit Design"')
    expect(html).toContain('aria-label="Show Design"')
  })

  it('shows a conflict under the name field', () => {
    state.value = {
      ...IDLE,
      errors: {
        create: {
          field: 'name',
          message: 'A topic with this name or address already exists.',
        },
      },
    }
    const html = render()
    expect(html).toContain('A topic with this name or address already exists.')
    expect(html).toContain('role="alert"')
    expect(html).toMatch(/<input[^>]*aria-invalid="true"/)
  })

  it('renders no delete control', () => {
    state.value = { ...IDLE, topics: [topic(1, 'AI')] }
    expect(render().toLowerCase()).not.toContain('delete')
    expect(render().toLowerCase()).not.toContain('remove')
  })

  it('shows the intro and a success notice', () => {
    state.value = { ...IDLE, topics: [topic(1, 'AI')], notice: 'Topic added.' }
    const html = render()
    expect(html).toContain('Topics group blogs by subject.')
    expect(html).toContain('Topic added.')
  })
})
