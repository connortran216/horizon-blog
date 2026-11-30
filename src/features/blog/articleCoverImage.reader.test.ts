import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { extractArticleCoverImage } from './articleCoverImage.logic'

describe('the reading page keeps lifting the first image', () => {
  it('derives its cover from the body, whatever cover_media_id a post carries', () => {
    const body = '![first](media://3)\n\nText ![other](media://9)'

    expect(extractArticleCoverImage(body)?.cover.src).toBe('media://3')
  })

  it('never reads cover_media_id in the reader files', () => {
    for (const file of ['articleCoverImage.logic.ts', 'pages/BlogDetailPage.tsx']) {
      expect(readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')).not.toContain(
        'cover_media_id',
      )
    }
  })
})
