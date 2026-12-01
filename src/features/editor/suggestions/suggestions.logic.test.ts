import { describe, expect, it } from 'vitest'

import { ApiError, ApiTimeoutError } from '../../../core/services/api.service'
import { generateMarkdownExcerpt } from '../../../core/utils/blog-mapping.utils'
import { buildExcerpt } from '../../../../scripts/seo/content.mjs'
import { extractArticleCoverImage } from '../../blog/articleCoverImage.logic'
import {
  groupSuggestedTags,
  inertDescription,
  insertDescription,
  rateLimitText,
  suggestionsErrorState,
  suggestedTagName,
  withSuggestedTag,
  withoutSuggestedTag,
} from './suggestions.logic'

describe('groupSuggestedTags', () => {
  it('groups existing and new tags in model order', () => {
    const grouped = groupSuggestedTags(
      [
        { name: 'Go', existing: true },
        { name: 'workers', existing: false },
        { name: 'backend', existing: true },
        { name: 'latency', existing: false },
      ],
      [],
    )

    expect(grouped).toEqual({ existing: ['go', 'backend'], fresh: ['workers', 'latency'] })
  })

  it('drops tags over 32 characters, empty names and tags already on the post', () => {
    const grouped = groupSuggestedTags(
      [
        { name: 'x'.repeat(33), existing: false },
        { name: 'x'.repeat(32), existing: false },
        { name: '   ', existing: false },
        { name: 'Already', existing: true },
        { name: 'go', existing: true },
        { name: 'GO', existing: false },
      ],
      ['already'],
    )

    expect(grouped).toEqual({ existing: ['go'], fresh: ['x'.repeat(32)] })
  })

  it('lower-cases names and collapses whitespace like the manual field', () => {
    expect(suggestedTagName('  Machine   Learning ')).toBe('machine learning')
    expect(groupSuggestedTags([{ name: 'DevOps', existing: false }], []).fresh).toEqual(['devops'])
  })

  it('removes bidi and invisible controls from names', () => {
    expect(suggestedTagName('go‮')).toBe('go')
    expect(suggestedTagName('​')).toBe('')
  })

  it('adds a tag through the manual input rules and removes it again', () => {
    expect(withSuggestedTag(['go'], 'Workers')).toEqual(['go', 'workers'])
    expect(withSuggestedTag(['go'], 'GO')).toEqual(['go'])
    expect(withSuggestedTag(['go'], 'x'.repeat(33))).toEqual(['go'])
    expect(withSuggestedTag(['go'], '   ')).toEqual(['go'])
    expect(withoutSuggestedTag(['go', 'workers'], 'Workers')).toEqual(['go'])
  })
})

describe('inertDescription', () => {
  it('removes link, image, emphasis, heading, list, table and html syntax', () => {
    const text = inertDescription(
      '# Title **bold** _it_ [link](https://e.test) ![img](x.png) <b>html</b> | a | ~~s~~ `code`',
    )

    expect(text).not.toMatch(/[\\`*_[\]<>|~#]/)
    expect(text).toContain('Title bold it')
    expect(text).toContain('link(https://e.test)')
  })

  it('strips a leading list or quote marker', () => {
    expect(inertDescription('- one')).toBe('one')
    expect(inertDescription('+ one')).toBe('one')
    expect(inertDescription('> quoted')).toBe('quoted')
    expect(inertDescription('1. first')).toBe('first')
    expect(inertDescription('2) second')).toBe('second')
    expect(inertDescription('- - nested')).toBe('nested')
    expect(inertDescription('---')).toBe('')
    expect(inertDescription('1.')).toBe('')
    expect(inertDescription('42)')).toBe('')
    expect(inertDescription('1.5 million users')).toBe('1.5 million users')
    expect(inertDescription('-5 degrees')).toBe('-5 degrees')
  })

  it('collapses newlines in the description', () => {
    expect(inertDescription('One\n\nTwo\r\n  three')).toBe('One Two three')
  })

  it('caps at 160 characters at a word boundary', () => {
    const long = `${'word '.repeat(60)}end`
    const text = inertDescription(long)

    expect(text.length).toBeLessThanOrEqual(160)
    expect(text.endsWith('word')).toBe(true)
    expect(inertDescription('x'.repeat(200))).toHaveLength(160)
  })

  it('is empty for non-text and for syntax only', () => {
    expect(inertDescription(null)).toBe('')
    expect(inertDescription(12)).toBe('')
    expect(inertDescription('***')).toBe('')
  })

  it('leaves no backslash in the excerpt of the inserted paragraph', () => {
    const description = inertDescription('Why guessing\\. and \\*escapes\\* break the sentence')
    const { next } = insertDescription('Body text here.', description)

    expect(description).toBe('Why guessing. and escapes break the sentence')
    expect(generateMarkdownExcerpt(next, 200)).toBe(`${description} Body text here.`)
    expect(generateMarkdownExcerpt(next, 200)).not.toContain('\\')
    expect(buildExcerpt(next, 200)).toBe(`${description} Body text here.`)
    expect(buildExcerpt(next, 200)).not.toContain('\\')
  })
})

describe('insertDescription', () => {
  const description = 'A short sentence about workers.'

  it('inserts after a lifted cover and its caption', () => {
    const markdown = '![hero](media://4)\n\n*A caption*\n\nFirst paragraph.\n\nSecond.'
    const { next, previous } = insertDescription(markdown, description)

    expect(previous).toBe(markdown)
    expect(next).toBe(
      `![hero](media://4)\n\n*A caption*\n\n${description}\n\nFirst paragraph.\n\nSecond.`,
    )
  })

  it('inserts after a cover that has no caption', () => {
    const { next } = insertDescription('![hero](media://4)\n\nFirst paragraph.', description)

    expect(next).toBe(`![hero](media://4)\n\n${description}\n\nFirst paragraph.`)
  })

  it('inserts at the top when the body does not open with an image', () => {
    expect(insertDescription('Opening words.\n\n![x](media://4)', description).next).toBe(
      `${description}\n\nOpening words.\n\n![x](media://4)`,
    )
    expect(insertDescription('', description).next).toBe(description)
    expect(insertDescription('  \n', description).next).toBe(description)
  })

  it('handles a cover that is the whole body', () => {
    expect(insertDescription('![hero](media://4)', description).next).toBe(
      `![hero](media://4)\n\n${description}`,
    )
  })

  it("keeps the reader's lifted cover unchanged after insertion", () => {
    for (const markdown of [
      '![hero](media://4)\n\n*A caption*\n\nBody.',
      '![hero](media://4)\n\nBody.',
      'Body only.\n\nMore.',
      '\n\n![hero](media://4)\n\n_Caption_\n\nBody.',
    ]) {
      const before = extractArticleCoverImage(markdown)
      const after = extractArticleCoverImage(insertDescription(markdown, description).next)

      expect(after?.cover).toEqual(before?.cover)
      expect(after?.caption).toEqual(before?.caption)
      if (before) expect(after?.content).toBe(`${description}\n\n${before.content}`.trim())
    }
  })
})

describe('suggestionsErrorState', () => {
  it('maps 503 to unavailable and 502 to retry', () => {
    expect(suggestionsErrorState(new ApiError('AI suggestions are not available', 503))).toEqual({
      kind: 'unavailable',
      message: "AI suggestions aren't available right now.",
    })
    expect(suggestionsErrorState(new ApiError('Could not get suggestions', 502))).toEqual({
      kind: 'retry',
      message: "Couldn't get suggestions.",
    })
  })

  it('tells 503 busy (Retry-After) from 503 off (none)', () => {
    expect(
      suggestionsErrorState(new ApiError('AI suggestions are busy, try again shortly', 503, 5000)),
    ).toEqual({
      kind: 'busy',
      message: 'AI suggestions are busy, try again shortly.',
      waitMs: 5000,
    })
    // The message text alone never decides it.
    expect(
      suggestionsErrorState(new ApiError('AI suggestions are busy, try again shortly', 503)).kind,
    ).toBe('unavailable')
    expect(
      suggestionsErrorState(new ApiError('AI suggestions are not available', 503, 5000)).kind,
    ).toBe('busy')
  })

  it('maps the other statuses to their sentence', () => {
    expect(suggestionsErrorState(new ApiError('x', 422)).message).toBe(
      'Add a title or some content first.',
    )
    expect(suggestionsErrorState(new ApiError('x', 403)).message).toBe(
      "You can't ask for suggestions on this post.",
    )
    expect(suggestionsErrorState(new ApiError('Post not found', 404)).kind).toBe('post-missing')
    expect(suggestionsErrorState(new ApiError('Something else', 404)).kind).toBe('retry')
    expect(suggestionsErrorState(new ApiError('timeout', 0)).kind).toBe('offline')
    expect(suggestionsErrorState(new ApiTimeoutError(25_000))).toEqual({
      kind: 'timeout',
      message: 'That took too long. Try again.',
    })
    expect(suggestionsErrorState(new TypeError('Failed to fetch')).kind).toBe('offline')
    expect(suggestionsErrorState(new Error('boom')).kind).toBe('retry')
  })

  it('uses Retry-After for 429', () => {
    expect(suggestionsErrorState(new ApiError('slow down', 429, 7000))).toEqual({
      kind: 'rate-limited',
      message: 'Try again in 7 seconds.',
      waitMs: 7000,
    })
    expect(suggestionsErrorState(new ApiError('x', 429)).waitMs).toBe(20_000)
    expect(suggestionsErrorState(new ApiError('x', 429, 900_000)).waitMs).toBe(60_000)
    expect(rateLimitText(1000)).toBe('Try again in 1 second.')
  })
})
