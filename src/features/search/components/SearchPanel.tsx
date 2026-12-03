/**
 * The navbar search: a labelled field, a polite live region and the results.
 *
 * It is one component for both widths - inside the header popover from `sm`, and at the top of the
 * mobile menu below it. The results are ordinary links, not an ARIA combobox: Tab moves through
 * them, and the arrow keys are a convenience that moves real focus to the next or previous link
 * (down from the field to the first result, up from the first result back to the field).
 *
 * Enter takes the query to the full blog search (an empty field goes to all blogs), except while an
 * IME composition is open. The live region stays mounted and only
 * its text changes: empty while a query is loading, then one announcement when it settles.
 */

import { useRef, type KeyboardEvent, type Ref } from 'react'
import { Box, VisuallyHidden } from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'

import { SearchField, Stack } from '../../../design-system'
import {
  fullSearchPath,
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

const SearchPanel = ({ onDone, inputRef }: SearchPanelProps) => {
  const navigate = useNavigate()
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

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Enter commits a word in an IME (Vietnamese Telex/VNI); keyCode 229 covers browsers that do not
    // set isComposing on the final keydown.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return

    if (event.key === 'Enter' && event.target === fieldRef.current) {
      event.preventDefault()
      navigate(fullSearchPath(typed.q))
      onDone()
      return
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

    const links = Array.from(
      resultsRef.current?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [],
    )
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

  return (
    <Stack gap={3} onKeyDown={handleKeyDown}>
      <SearchField
        ref={setRefs}
        label="Search Horizon"
        value={input}
        maxLength={100}
        autoComplete="off"
        enterKeyHint="search"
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
      <Box ref={resultsRef}>
        <SearchResults
          status={status}
          result={result}
          query={query}
          retryAfterMs={rateLimitWaitMs(error)}
          onRetry={retry}
          onDone={onDone}
        />
      </Box>
    </Stack>
  )
}

export default SearchPanel
