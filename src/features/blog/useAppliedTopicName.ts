import { useEffect, useState } from 'react'

import { getBlogService } from '../../core'

/**
 * The display name of an applied topic that the topic list does not offer (hidden, empty, or not
 * loaded yet). Until `GET /topics/{slug}` answers, and when it fails or says 404, the slug itself
 * stands in, so the control never names a different filter than the one applied.
 */
export const useAppliedTopicName = (
  slug: string | undefined,
  enabled: boolean,
): string | undefined => {
  const [resolved, setResolved] = useState<{ slug: string; name: string } | null>(null)

  useEffect(() => {
    if (!slug || !enabled) return undefined
    let current = true

    Promise.resolve()
      .then(() => getBlogService().getPublicTopic(slug))
      .then((detail) => {
        if (current && detail?.name) setResolved({ slug, name: detail.name })
      })
      .catch(() => {
        // A 404 or any failure: the slug is the name.
      })

    return () => {
      current = false
    }
  }, [enabled, slug])

  if (!slug) return undefined
  return resolved?.slug === slug ? resolved.name : slug
}
