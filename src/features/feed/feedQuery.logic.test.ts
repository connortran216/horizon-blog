import { describe, expect, it } from 'vitest'

import {
  clampFeedPage,
  feedDividerInput,
  feedErrorCopy,
  feedEmptyState,
  readFeed,
  withoutKeys,
  writeFeed,
} from './feedQuery.logic'

const params = (query: string) => new URLSearchParams(query)

describe('readFeed', () => {
  it('reads for-you and following', () => {
    expect(readFeed(params('feed=for-you'), { auth: 'signed-in' })).toEqual({
      feed: 'for-you',
      strip: [],
    })
    expect(readFeed(params('feed=following'), { auth: 'signed-in' }).feed).toBe('following')
  })

  it('shows Latest with nothing to strip when there is no feed', () => {
    expect(readFeed(params('page=2'), { auth: 'signed-in' })).toEqual({
      feed: 'latest',
      strip: [],
    })
  })

  it.each(['feed=', 'feed=garbage', 'feed=undefined', 'feed=latest', 'feed=For-You'])(
    'strips an empty, unknown or undefined feed: %s',
    (query) => {
      const read = readFeed(params(query), { auth: 'signed-in' })

      expect(read.feed).toBe('latest')
      expect(read.strip).toEqual(['feed'])
    },
  )

  it('strips feed for a guest', () => {
    const read = readFeed(params('feed=for-you'), { auth: 'guest' })

    expect(read).toEqual({ feed: 'latest', strip: ['feed'] })
  })

  it('keeps a valid feed while the session is loading', () => {
    const read = readFeed(params('feed=following'), { auth: 'loading' })

    expect(read).toEqual({ feed: 'following', strip: [] })
  })

  it('strips blog filters and the page of a filtered list on a personal tab', () => {
    const read = readFeed(
      params('feed=following&q=go&tags=a,b&topic=ai&language=vi&sort=most_read&page=3'),
      {
        auth: 'signed-in',
        blogFilters: true,
      },
    )

    expect(read.feed).toBe('following')
    expect(read.strip).toEqual(['q', 'tags', 'topic', 'language', 'sort', 'page'])
  })

  it('keeps the filters of a reader whose session is still loading, or who is a guest', () => {
    const query = 'feed=for-you&topic=ai&page=2'

    expect(readFeed(params(query), { auth: 'loading', blogFilters: true })).toEqual({
      feed: 'for-you',
      strip: [],
    })
    expect(readFeed(params(query), { auth: 'guest', blogFilters: true })).toEqual({
      feed: 'latest',
      strip: ['feed'],
    })
  })

  it('keeps the page of a personal tab that carries no filters', () => {
    const read = readFeed(params('feed=for-you&page=3'), { auth: 'signed-in', blogFilters: true })

    expect(read.strip).toEqual([])
  })

  it('leaves blog filters alone on Latest and where they do not apply', () => {
    expect(
      readFeed(params('q=go&topic=ai'), { auth: 'signed-in', blogFilters: true }).strip,
    ).toEqual([])
    expect(readFeed(params('feed=for-you&q=go'), { auth: 'signed-in' }).strip).toEqual([])
  })
})

describe('writeFeed', () => {
  it('clears page and filters when switching tab', () => {
    const next = writeFeed(
      params('page=4&q=go&tags=a&topic=ai&language=vi&sort=most_read&x=1'),
      'following',
    )

    expect(next.toString()).toBe('x=1&feed=following')
  })

  it('writes no feed param for Latest', () => {
    const next = writeFeed(params('feed=for-you&page=2'), 'latest')

    expect(next.toString()).toBe('')
  })

  it('does not change the query it was given', () => {
    const original = params('feed=for-you&page=2')
    writeFeed(original, 'latest')

    expect(original.toString()).toBe('feed=for-you&page=2')
  })
})

describe('withoutKeys', () => {
  it('removes only the named keys', () => {
    expect(withoutKeys(params('a=1&b=2&c=3'), ['a', 'c']).toString()).toBe('b=2')
  })
})

describe('feedDividerInput', () => {
  const posts = [{ language: 'vi' as const }, { language: 'en' as const }]

  it('draws no divider for a personalised For you', () => {
    const input = feedDividerInput({
      feed: 'for-you',
      personalized: true,
      echo: 'vi',
      posts,
      page: 1,
    })

    expect(input.grouped).toBe(false)
  })

  it('applies the E1 divider to Following and unpersonalised For you', () => {
    const following = feedDividerInput({
      feed: 'following',
      personalized: undefined,
      echo: 'vi',
      posts,
      page: 2,
    })
    const latestLike = feedDividerInput({
      feed: 'for-you',
      personalized: false,
      echo: 'en',
      posts,
      page: 1,
    })

    expect(following).toEqual({
      posts,
      echo: 'vi',
      grouped: true,
      languageFiltered: false,
      page: 2,
    })
    expect(latestLike.grouped).toBe(true)
    expect(latestLike.echo).toBe('en')
  })

  it('treats a missing personalized flag as grouped', () => {
    expect(
      feedDividerInput({ feed: 'for-you', personalized: undefined, echo: 'vi', posts, page: 1 })
        .grouped,
    ).toBe(true)
  })
})

describe('feedEmptyState', () => {
  const base = { personalized: undefined, hasFollows: undefined, total: 5 }

  it('picks the empty state from the flags', () => {
    expect(feedEmptyState({ ...base, feed: 'for-you', personalized: false })).toBe(
      'choose-topics-notice',
    )
    expect(feedEmptyState({ ...base, feed: 'for-you', personalized: true })).toBe('none')
    expect(feedEmptyState({ ...base, feed: 'following', hasFollows: false, total: 0 })).toBe(
      'no-follows',
    )
    expect(feedEmptyState({ ...base, feed: 'following', hasFollows: true, total: 0 })).toBe(
      'following-empty',
    )
    expect(feedEmptyState({ ...base, feed: 'following', hasFollows: true, total: 4 })).toBe('none')
  })

  it('says nothing for a following answer without the flag', () => {
    expect(feedEmptyState({ ...base, feed: 'following', total: 0 })).toBe('none')
  })
})

describe('clampFeedPage', () => {
  it.each([
    [0, 1],
    [-4, 1],
    [3, 3],
    [1_000_000, 1_000_000],
    [1_000_001, 1_000_000],
    [Number.NaN, 1],
    [2.9, 2],
  ])('clamps %s to %s', (page, expected) => {
    expect(clampFeedPage(page)).toBe(expected)
  })
})

describe('feedErrorCopy', () => {
  it('says wait for a rate limit and one plain sentence otherwise', () => {
    expect(feedErrorCopy('rate-limited')).toContain('Wait a moment, then try again.')
    expect(feedErrorCopy('error')).toBe('This list could not load right now.')
  })
})
