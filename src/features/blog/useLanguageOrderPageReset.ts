import { useEffect, useRef } from 'react'
import type { LanguagePriority } from '../../core/utils/language-priority'

/**
 * A list that is paged by `?page` returns to page 1 when the reader's language order changes,
 * because the order changed and the old page number no longer points at the same blogs.
 *
 * Returns `true` for the render in which the order has just changed on a later page. The caller
 * skips its fetch for that render: `resetPage` moves the URL to page 1 and the list is fetched once,
 * with the new order and page 1, instead of once for a page that is about to disappear.
 */
export const useLanguageOrderPageReset = (
  priority: LanguagePriority,
  page: number,
  resetPage: () => void,
): boolean => {
  const seen = useRef(priority)
  const resetting = priority !== seen.current && page > 1
  const reset = useRef(resetPage)
  reset.current = resetPage

  useEffect(() => {
    if (seen.current === priority) return
    seen.current = priority
    if (page > 1) reset.current()
  }, [priority, page])

  return resetting
}
