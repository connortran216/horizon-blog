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

export const LanguageNotice = ({ language }: { language: PostLanguage }) => (
  <Text role="status" recipe="metadata" data-language-notice="">
    No blogs in {languageName(language)} yet, so every language is shown.
  </Text>
)
