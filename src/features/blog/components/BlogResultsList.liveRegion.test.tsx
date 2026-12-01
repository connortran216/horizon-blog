// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import theme from '../../../theme/horizon'
import type { LanguageDividerPlacement } from '../languageDivider.logic'
import BlogResultsList from './BlogResultsList'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

const post = (id: number): BlogPostSummary => ({
  id: String(id),
  title: `Post number ${id}`,
  excerpt: `Excerpt ${id}`,
  author: { id: 7, username: 'Sample Author' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  readingTime: 4,
  tags: [],
  featuredImage: undefined,
  status: 'published',
  slug: String(id),
  publishedAt: null,
  series: null,
  language: 'vi',
})

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const render = (props: {
  loading?: boolean
  languageDivider?: LanguageDividerPlacement
  statusNotice?: string
}) =>
  act(async () =>
    root.render(
      <ChakraProvider theme={theme}>
        <MemoryRouter>
          <BlogResultsList
            posts={[post(1), post(2)]}
            total={2}
            page={1}
            pageSize={10}
            loading={props.loading ?? false}
            error={null}
            onRetry={() => undefined}
            onPageChange={() => undefined}
            heading="Blogs worth reading next"
            eyebrow="Latest blogs"
            emptyState={null}
            languageDivider={props.languageDivider}
            statusNotice={props.statusNotice}
          />
        </MemoryRouter>
      </ChakraProvider>,
    ),
  )

const regions = () => Array.from(container.querySelectorAll<HTMLElement>('[role="status"]'))

describe('BlogResultsList live regions', () => {
  it('keeps the language notice region mounted and changes only its text', async () => {
    await render({ languageDivider: { kind: 'none' } })
    const before = regions()
    expect(before).toHaveLength(1)
    expect(before[0].textContent).toBe('')

    await render({ languageDivider: { kind: 'notice', language: 'en' } })
    const after = regions()
    expect(after).toHaveLength(1)
    expect(after[0]).toBe(before[0])
    expect(after[0].textContent).toBe('No blogs in English yet, so every language is shown.')

    // Through a loading pass the region is still the same element, then empty again.
    await render({ loading: true, languageDivider: { kind: 'notice', language: 'en' } })
    expect(regions()[0]).toBe(before[0])
    expect(regions()[0].textContent).toBe('')

    await render({ languageDivider: { kind: 'none' } })
    expect(regions()[0]).toBe(before[0])
    expect(regions()[0].textContent).toBe('')
  })

  it('keeps a caller status notice mounted, empty when it has nothing to say', async () => {
    await render({ statusNotice: '' })
    const before = regions()
    expect(before.some((node) => node.textContent === '')).toBe(true)

    await render({ statusNotice: 'Most read is not available.' })
    const after = regions()
    expect(before.every((node) => after.includes(node))).toBe(true)
    expect(after.some((node) => node.textContent === 'Most read is not available.')).toBe(true)
  })
})
