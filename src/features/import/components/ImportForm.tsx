/**
 * The import form: two tabs (a link, or a Markdown file), the ownership confirmation and Import.
 *
 * Composed from `Field`, `Input`, `Checkbox`, `Button`, `FeedbackSurface` and `PermissionState`;
 * the tabs are Chakra's, as in the profile's posts section (the design system has no tabs yet).
 *
 * - Import never takes the control out of the tab order: while it is not ready, or a 429/503 wait
 *   runs, it is `aria-disabled` (passed only when true, so the Button's own loading state is not
 *   overridden) and the submit that follows is ignored by the hook. Pressing it when something is
 *   missing says what.
 * - A submit is a form submit, so Enter in a field and the button take the same path, and the
 *   hook refuses both during a wait.
 * - While waiting, the inputs are disabled and the tabs cannot change; "Stop waiting" is in
 *   `ImportWaiting`. When the wait ends in anything but success, focus returns to Import.
 * - Errors are announced by `Field`; the page-level ones sit in a status region.
 */

import { useEffect, useRef, type ChangeEvent, type FormEvent } from 'react'
import { Box, Tab, TabList, TabPanel, TabPanels, Tabs } from '@chakra-ui/react'

import {
  Button,
  Checkbox,
  FeedbackSurface,
  Field,
  Input,
  PermissionState,
  Stack,
  Text,
} from '../../../design-system'
import { componentTokens, radii, space } from '../../../theme/tokens'
import { IMPORT_FILE_ACCEPT, busyText, rateLimitText } from '../import.logic'
import type { useImportPost } from '../useImportPost'
import { ImportWaiting } from './ImportWaiting'

type Model = ReturnType<typeof useImportPost>

const tabStyle = {
  borderRadius: radii.tag,
  paddingInline: componentTokens.control.paddingX,
  minHeight: componentTokens.control.minTouchTarget,
  bg: componentTokens.workspace.bg,
  color: componentTokens.control.quietFg,
  transitionProperty: 'common',
  transitionDuration: componentTokens.control.transition,
  transitionTimingFunction: 'standard',
  _selected: {
    bg: componentTokens.control.quietHoverBg,
    color: componentTokens.control.solidBg,
  },
} as const

const LINK_HINT =
  'Medium, dev.to, Viblo, Substack or your own blog. Pages that need JavaScript to show text may come in empty.'
const FILE_HINT = '.md, .markdown or .txt, up to 1 MB.'
const ORIGINAL_HINT = 'Readers see this host, and search engines are pointed to it.'
const OWNERSHIP_LABEL = 'I wrote this article and may republish it here.'

export interface ImportFormProps {
  model: Model
}

export const ImportForm = ({ model }: ImportFormProps) => {
  const { waiting, inWait } = model
  const importRef = useRef<HTMLButtonElement>(null)
  const wasWaiting = useRef(false)

  // The Stop waiting button took focus when the wait began; give it back when it ends in anything
  // but a navigation (this component is gone by then).
  useEffect(() => {
    if (wasWaiting.current && !waiting) importRef.current?.focus()
    wasWaiting.current = waiting
  }, [waiting])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    model.submit()
  }

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    model.setFile(event.target.files?.[0] ?? null)
    // The file is kept in state; clearing the input lets the same file be picked again and
    // still fire a change.
    event.target.value = ''
  }

  const locked = !waiting && (!model.ready || inWait)
  const failure = model.failure
  const waitKind = failure?.kind === 'rate-limited' || failure?.kind === 'busy'
  // The one live region: mounted empty with the form, and only its text changes.
  const status = waiting
    ? model.stageText
    : waitKind && failure
      ? failure.message
      : model.aborted
        ? model.abortedText
        : ''

  return (
    <Box as="form" noValidate onSubmit={submit} aria-label="Import a post">
      <Stack gap={6}>
        <Tabs
          variant="unstyled"
          index={model.tab === 'link' ? 0 : 1}
          onChange={(index) => model.setTab(index === 0 ? 'link' : 'file')}
          isLazy
          lazyBehavior="keepMounted"
        >
          <TabList gap={space[3]} flexWrap="wrap">
            <Tab {...tabStyle} isDisabled={waiting}>
              From a link
            </Tab>
            <Tab {...tabStyle} isDisabled={waiting}>
              From a Markdown file
            </Tab>
          </TabList>
          <TabPanels>
            <TabPanel paddingInline={0} paddingBlockStart={space[6]}>
              <Field
                label="Article address"
                hint={LINK_HINT}
                error={model.errors.url ?? undefined}
                isDisabled={waiting}
                isRequired
              >
                <Input
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://"
                  value={model.url}
                  onChange={(event) => model.setUrl(event.target.value)}
                />
              </Field>
            </TabPanel>
            <TabPanel paddingInline={0} paddingBlockStart={space[6]}>
              <Stack gap={6}>
                <Field
                  label="Markdown file"
                  hint={FILE_HINT}
                  error={model.errors.file ?? undefined}
                  isDisabled={waiting}
                  isRequired
                >
                  <Input
                    key={model.viewerKey}
                    type="file"
                    accept={IMPORT_FILE_ACCEPT}
                    onChange={chooseFile}
                  />
                </Field>
                {model.file ? (
                  <Text recipe="metadata" data-import-file>
                    Selected: <bdi>{model.file.name}</bdi>
                  </Text>
                ) : null}
                <Field
                  label="Where it was first published (optional)"
                  hint={ORIGINAL_HINT}
                  error={model.errors.originalUrl ?? undefined}
                  isDisabled={waiting}
                >
                  <Input
                    type="url"
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="https://"
                    value={model.originalUrl}
                    onChange={(event) => model.setOriginalUrl(event.target.value)}
                  />
                </Field>
              </Stack>
            </TabPanel>
          </TabPanels>
        </Tabs>

        <Field
          label="Ownership"
          labelHidden
          control="group"
          error={model.errors.owned ?? undefined}
        >
          <Checkbox
            isChecked={model.owned}
            isDisabled={waiting}
            onChange={(event) => model.setOwned(event.target.checked)}
          >
            {OWNERSHIP_LABEL}
          </Checkbox>
        </Field>

        <Stack direction="row" gap={3} align="center" wrap="wrap" collapseAt={undefined}>
          <Button
            ref={importRef}
            type="submit"
            tone="primary"
            // Not `isLoading`: that adds a status region of its own, and the form has exactly one.
            {...(waiting ? { 'aria-busy': true } : {})}
            {...(locked || waiting ? { 'aria-disabled': true } : {})}
          >
            {waiting ? 'Importing' : 'Import'}
          </Button>
        </Stack>

        <Text recipe="metadata" role="status" aria-live="polite" data-import-status>
          {status}
        </Text>

        {waiting ? <ImportWaiting onStop={model.stop} /> : null}

        {failure && waitKind ? (
          <>
            {/* The opening sentence is in the status region; the countdown is not announced. */}
            <Text recipe="metadata" data-import-wait>
              {failure.kind === 'busy' ? busyText(model.waitMs) : rateLimitText(model.waitMs)}
            </Text>
          </>
        ) : null}
        {failure && failure.kind === 'forbidden' ? (
          <PermissionState deniedAction="import posts" align="start" />
        ) : null}
        {failure && !waitKind && failure.kind !== 'forbidden' ? (
          <FeedbackSurface tone="error" headline={failure.message} align="start" />
        ) : null}
      </Stack>
    </Box>
  )
}
