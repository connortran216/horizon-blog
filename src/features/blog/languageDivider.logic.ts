import type { PostLanguage } from '../../core/types/blog.types'
import type { LanguagePriority } from '../../core/utils/language-priority'

export interface LanguageDividerInput {
  posts: ReadonlyArray<{ language?: PostLanguage | null }>
  /** The language order the backend APPLIED (echo). Never the one the reader asked for. */
  echo: LanguagePriority | undefined
  /** False for search results: the backend boosts there, it does not group. */
  grouped: boolean
  languageFiltered: boolean
  page: number
}

export type LanguageDividerPlacement =
  | { kind: 'none' }
  | { kind: 'notice'; language: PostLanguage }
  | { kind: 'divider'; index: number; language: PostLanguage }

const NONE: LanguageDividerPlacement = { kind: 'none' }

/**
 * Where the "More blogs" divider goes in a grouped list, or whether to say there is nothing in the
 * preferred language. Drawn from the echoed order and each post's language: the frontend never
 * re-sorts, so the first post of another language (a `null` language counts as another) is where the
 * backend's second group starts, also on a page that holds only one group.
 */
export const languageDividerPlacement = ({
  posts,
  echo,
  grouped,
  languageFiltered,
  page,
}: LanguageDividerInput): LanguageDividerPlacement => {
  if (!grouped || languageFiltered) return NONE
  if (echo !== 'en' && echo !== 'vi') return NONE

  const index = posts.findIndex((post) => (post.language ?? null) !== echo)
  if (index === -1) return NONE
  if (index === 0 && page <= 1) return { kind: 'notice', language: echo }
  return { kind: 'divider', index, language: echo }
}
