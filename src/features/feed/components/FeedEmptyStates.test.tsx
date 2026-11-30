import { ChakraProvider } from '@chakra-ui/react'
import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import theme from '../../../theme/horizon'
import {
  CHOOSE_TOPICS_COPY,
  ChooseTopicsNotice,
  FeedEmptyState,
  FeedSignInPrompt,
} from './FeedEmptyStates'

const render = (node: React.ReactNode) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>{node}</MemoryRouter>
      </ChakraProvider>,
    ),
  ).window.document

describe('ChooseTopicsNotice', () => {
  it('renders the choose-topics notice in a mounted status region', () => {
    const doc = render(<ChooseTopicsNotice visible onSaved={() => undefined} />)

    const region = doc.querySelector('[role="status"]')
    expect(region?.textContent).toBe(CHOOSE_TOPICS_COPY)
    expect(region?.textContent).toBe(
      'Choose topics you like and For you puts them first. Until then, this is the latest writing.',
    )
    const button = Array.from(doc.querySelectorAll('button')).find(
      (item) => item.textContent === 'Choose topics',
    )
    expect(button).toBeDefined()
    // The action is not an announcement.
    expect(region?.contains(button!)).toBe(false)
  })

  it('keeps the status region mounted, empty, with no button when there is nothing to say', () => {
    const doc = render(<ChooseTopicsNotice visible={false} onSaved={() => undefined} />)

    expect(doc.querySelector('[role="status"]')?.textContent).toBe('')
    expect(doc.querySelector('button')).toBeNull()
  })
})

describe('FeedEmptyState', () => {
  it('renders the no-follows empty state with Browse blogs', () => {
    const doc = render(<FeedEmptyState kind="no-follows" />)

    expect(doc.body.textContent).toContain('No blogs from writers you follow yet.')
    expect(doc.body.textContent).toContain(
      'Follow writers you like and their new blogs appear here.',
    )
    expect(doc.querySelector('a')?.getAttribute('href')).toBe('/blog')
    expect(doc.querySelector('a')?.textContent).toBe('Browse blogs')
  })

  it('renders the following-empty state', () => {
    const doc = render(<FeedEmptyState kind="following-empty" />)

    expect(doc.body.textContent).toContain('No new blogs from writers you follow yet.')
    expect(doc.body.textContent).toContain("The writers you follow haven't published anything yet.")
    expect(doc.querySelector('a')?.getAttribute('href')).toBe('/blog')
  })
})

describe('FeedSignInPrompt', () => {
  it('renders the sign-in prompt with the return path', () => {
    const doc = render(<FeedSignInPrompt from="/blog?feed=following&page=2" />)

    expect(doc.body.textContent).toContain('Sign in again to see this list.')
    const link = doc.querySelector('a')!
    expect(link.textContent).toBe('Sign in')
    expect(link.getAttribute('href')).toBe('/login')
  })
})
