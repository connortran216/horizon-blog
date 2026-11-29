import type { PostLanguage } from '../types/blog.types'

/** Which language a reader wants first. `both` is the default and is never sent to the API. */
export type LanguagePriority = 'both' | PostLanguage

export const LANGUAGE_PRIORITY_STORAGE_KEY = 'horizon_blog_language_priority'

export const LANGUAGE_PRIORITY_OPTIONS: readonly LanguagePriority[] = ['both', 'en', 'vi']

export const parseLanguagePriority = (value: unknown): LanguagePriority =>
  value === 'en' || value === 'vi' ? value : 'both'

/** The `language_priority` request value; undefined for `both` so default requests stay unchanged. */
export const languagePriorityParam = (
  priority: LanguagePriority | undefined,
): PostLanguage | undefined => (priority === 'en' || priority === 'vi' ? priority : undefined)

/** The trailing service argument for a list call: nothing for `both`, so default calls stay as they were. */
export const languagePriorityArg = (
  priority: LanguagePriority | undefined,
): [] | [PostLanguage] => {
  const param = languagePriorityParam(priority)
  return param ? [param] : []
}

export const languageOptionLabel = (priority: LanguagePriority): string => {
  if (priority === 'en') return 'English first'
  if (priority === 'vi') return 'Vietnamese first'
  return 'Both languages'
}

/** Short label shown beside the header icon from `xl`. */
export const languageOptionShortLabel = (priority: LanguagePriority): string =>
  priority === 'both' ? 'Both' : languageOptionLabel(priority)

export const languageName = (language: PostLanguage): string =>
  language === 'en' ? 'English' : 'Vietnamese'
