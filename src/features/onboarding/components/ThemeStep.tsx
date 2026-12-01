/** Light / Dark choice, shared by onboarding step 3 and the profile's Reading preferences. */

import { RadioGroup } from '@chakra-ui/react'

import { Field, Radio, Stack, Text } from '../../../design-system'
import type { AccountTheme } from '../accountSync.logic'

export interface ThemeStepProps {
  theme: AccountTheme
  onThemeChange: (value: AccountTheme) => void
  isDisabled?: boolean
  idPrefix?: string
  /** The lead sentence; the profile dialog does not repeat it. */
  showLead?: boolean
}

const ThemeStep = ({
  theme,
  onThemeChange,
  isDisabled = false,
  idPrefix = 'onboarding',
  showLead = true,
}: ThemeStepProps) => (
  <Stack gap={6}>
    {showLead ? <Text>You can switch any time from the header.</Text> : null}
    <Field control="group" label="Theme" isDisabled={isDisabled}>
      <RadioGroup
        name={`${idPrefix}-theme`}
        value={theme}
        onChange={(value) => onThemeChange(value === 'dark' ? 'dark' : 'light')}
      >
        <Stack gap={1}>
          <Radio value="light">Light</Radio>
          <Radio value="dark">Dark</Radio>
        </Stack>
      </RadioGroup>
    </Field>
  </Stack>
)

export default ThemeStep
