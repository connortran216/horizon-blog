// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import { ChooseTopicsNotice } from './FeedEmptyStates'

const dialog = vi.hoisted(() => ({
  open: vi.fn(),
  hook: vi.fn(),
}))

vi.mock('../../onboarding/components/ReadingPreferencesDialog', () => ({
  useReadingPreferencesDialog: (options: { onSaved?: () => void }) => {
    dialog.hook(options)
    return { open: dialog.open, dialog: <div data-testid="preferences-dialog" /> }
  },
}))

describe('ChooseTopicsNotice', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    dialog.open.mockReset()
    dialog.hook.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('opens the reading preferences in place and refetches once they are saved', async () => {
    const onSaved = vi.fn()
    await act(async () =>
      root.render(
        <ChakraProvider theme={theme}>
          <ChooseTopicsNotice visible onSaved={onSaved} />
        </ChakraProvider>,
      ),
    )

    const button = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === 'Choose topics',
    )!
    await act(async () => button.click())

    expect(dialog.open).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-testid="preferences-dialog"]')).not.toBeNull()
    // The dialog is told what to do after a save: the list asks again.
    const options = dialog.hook.mock.calls[0][0] as { onSaved: () => void }
    options.onSaved()
    expect(onSaved).toHaveBeenCalledTimes(1)
  })
})
