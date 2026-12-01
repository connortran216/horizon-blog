/**
 * The language order choice inside the mobile menu (below `sm`).
 *
 * The 320 px header has no room for another 44 px control, so the same choice the header menu
 * offers from `sm` is a labelled radio group under the site links: a real `fieldset`-style group
 * (`Field control="group"`) of three 44 px radios, with the hint that the choice stays in this
 * browser.
 */

import { RadioGroup } from '@chakra-ui/react'

import { Field, Radio, Stack } from '../../design-system'
import { useAccountPreferences } from '../../context/AccountPreferencesContext'
import { useLanguagePriority } from '../../context/LanguagePriorityContext'
import {
  LANGUAGE_PRIORITY_OPTIONS,
  languageOptionLabel,
  parseLanguagePriority,
} from '../../core/utils/language-priority'

const LanguagePriorityRadios = () => {
  const { priority } = useLanguagePriority()
  const { chooseLanguageOrder } = useAccountPreferences()

  return (
    <Field control="group" label="Language order" hint="Your choice is saved in this browser.">
      <RadioGroup
        name="language-order"
        value={priority}
        onChange={(value) => chooseLanguageOrder(parseLanguagePriority(value))}
      >
        <Stack gap={1}>
          {LANGUAGE_PRIORITY_OPTIONS.map((option) => (
            <Radio key={option} value={option}>
              {languageOptionLabel(option)}
            </Radio>
          ))}
        </Stack>
      </RadioGroup>
    </Field>
  )
}

export default LanguagePriorityRadios
