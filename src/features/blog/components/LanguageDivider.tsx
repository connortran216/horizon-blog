/**
 * The two pieces of copy a language-ordered list adds: the labelled divider where the preferred
 * language ends, and the one-line notice when there is nothing in that language yet.
 */

import { Divider, Stack, Text } from '../../../design-system'
import { languageName } from '../../../core/utils/language-priority'
import type { PostLanguage } from '../../../core/types/blog.types'

export const LanguageDivider = ({ language }: { language: PostLanguage }) => (
  <Stack gap={2} data-language-divider="">
    <Divider label="More blogs" />
    <Text recipe="metadata" textAlign="center">
      {languageName(language)} blogs come first. The rest follow.
    </Text>
  </Stack>
)

/**
 * The one-line notice as a live region that stays mounted: screen readers announce a change to the
 * text of a region that is already there, not one inserted with its text in place. Empty (and
 * without the `data-language-notice` marker) when there is nothing to say.
 */
export const LanguageNotice = ({ language }: { language?: PostLanguage }) => (
  <Text
    role="status"
    recipe="metadata"
    mb={language ? 6 : 0}
    {...(language ? { 'data-language-notice': '' } : {})}
  >
    {language ? `No blogs in ${languageName(language)} yet, so every language is shown.` : null}
  </Text>
)
