/**
 * The navbar search: a labelled field, a polite live region and the results.
 *
 * It is one component for both widths - the header's palette from `sm` (`variant="palette"`, where
 * the dialog is the field's frame), and at the top of the mobile menu below it. The results are ordinary links, not an ARIA combobox: Tab moves through
 * them, and the arrow keys are a convenience that moves real focus to the next or previous link
 * (down from the field to the first result, up from the first result back to the field).
 *
 * Enter opens the first result, the one the list marks - the answer is already on screen, so it
 * does not send the reader to another page to search again. With nothing settled to open (an
 * empty field, a query still loading, no match) Enter does nothing, and it is ignored while an IME
 * composition is open. The full blog list for a query is a link in the results. The live region stays mounted and only
 * its text changes: empty while a query is loading, then one announcement when it settles.
 */

import { useRef, type KeyboardEvent, type Ref } from 'react'
import { Box, VisuallyHidden } from '@chakra-ui/react'

import { SearchField } from '../../../design-system'
import { space } from '../../../theme/tokens'
import {
  rateLimitWaitMs,
  searchAnnouncement,
  searchQuery,
  searchStatus,
  type SearchStatus,
} from '../search.logic'
import { useSiteSearch } from '../useSiteSearch'
import SearchResults from './SearchResults'

interface SearchPanelProps {
  /** Called when the reader has chosen something, so the host can close. */
  onDone: () => void
  inputRef?: Ref<HTMLInputElement>
  /** `palette` when a dialog frames the panel; `inline` when it sits in a page or a menu. */
  variant?: 'inline' | 'palette'
}

/** What a screen reader hears once a query has settled. Silent below two characters and while loading. */
const liveText = (status: SearchStatus, query: string, announcement: string): string => {
  if (status === 'results') return announcement
  if (status === 'empty') return `Nothing matches "${query}".`
  if (status === 'error') return "Search isn't available right now."
  if (status === 'rate-limited')
    return 'Too many searches in a short time. Wait a moment, then try again.'
  return ''
}

const SearchPanel = ({ onDone, inputRef, variant = 'inline' }: SearchPanelProps) => {
  const { input, setInput, answeredQuery, loading, result, error, retry } = useSiteSearch()
  const fieldRef = useRef<HTMLInputElement | null>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  const status = searchStatus({ input, loading, error, result })
  const typed = searchQuery(input)
  // A reserved word is answered locally, so it names what was typed; everything else names what was asked.
  const query = typed.rejected ? typed.q : answeredQuery
  const text = liveText(status, query, result ? searchAnnouncement(result) : '')

  const setRefs = (node: HTMLInputElement | null) => {
    fieldRef.current = node
    if (typeof inputRef === 'function') inputRef(node)
    else if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = node
  }

  const resultLinks = () =>
    Array.from(resultsRef.current?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [])

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Enter commits a word in an IME (Vietnamese Telex/VNI); keyCode 229 covers browsers that do not
    // set isComposing on the final keydown.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return

    if (event.key === 'Enter' && event.target === fieldRef.current) {
      event.preventDefault()
      // A real click, so the link's own routing and the panel's close-on-follow both run.
      if (status === 'results') resultLinks()[0]?.click()
      return
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

    const links = resultLinks()
    const index = links.indexOf(document.activeElement as HTMLAnchorElement)
    const fromField = event.target === fieldRef.current
    if (!fromField && index === -1) return

    if (event.key === 'ArrowDown') {
      const next = links[fromField ? 0 : Math.min(index + 1, links.length - 1)]
      if (!next) return
      event.preventDefault()
      next.focus()
      return
    }

    if (fromField) return
    event.preventDefault()
    if (index === 0) fieldRef.current?.focus()
    else links[index - 1].focus()
  }

  const palette = variant === 'palette'
  const showsResults = status !== 'hint'

  return (
    <Box
      display="flex"
      flexDirection="column"
      gap={palette ? 0 : space[3]}
      onKeyDown={handleKeyDown}
    >
      <SearchField
        ref={setRefs}
        variant={palette ? 'plain' : 'pill'}
        label="Search Horizon"
        value={input}
        maxLength={100}
        autoComplete="off"
        enterKeyHint="go"
        placeholder="Search blogs, authors, topics"
        onChange={(event) => setInput(event.target.value)}
        onClear={() => {
          setInput('')
          fieldRef.current?.focus()
        }}
      />
      <VisuallyHidden role="status" aria-live="polite" aria-atomic="true">
        {text}
      </VisuallyHidden>
      {/* In the palette the list is a second region under a rule, and it scrolls on its own so the field stays put. */}
      <Box
        ref={resultsRef}
        {...(palette && showsResults
          ? {
              p: space[4],
              borderTopWidth: '1px',
              borderColor: 'border.subtle',
              maxH: '60vh',
              overflowY: 'auto',
            }
          : {})}
      >
        <SearchResults
          status={status}
          result={result}
          query={query}
          retryAfterMs={rateLimitWaitMs(error)}
          onRetry={retry}
          onDone={onDone}
        />
      </Box>
    </Box>
  )
}

export default SearchPanel
