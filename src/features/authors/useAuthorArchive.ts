/**
 * The author archive, resolved from the URL and nothing else.
 *
 * The id used to come from React Router's location state, cached in
 * `sessionStorage` against the slug. Both are properties of a browsing session,
 * so the page only worked for a reader who had already clicked an author link in
 * this tab: a shared link, a bookmark, a search result and a crawler all arrived
 * with an empty cache and no history state, and got "The author identifier is
 * invalid."
 *
 * Neither is kept as a fast path. A fast path would leave the cold path - the one
 * that was broken - exercised only by strangers, which is how it broke without
 * anyone noticing.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ApiError,
  authorCanonicalRedirect,
  getBlogService,
  parseAuthorRouteSegment,
} from '../../core'
import {
  AuthorArchiveData,
  AuthorArchiveErrorState,
  AuthorArchiveUser,
  AuthorPostsPage,
} from './authors.types'

const DEFAULT_PAGE_SIZE = 6

const NOT_FOUND_ERROR = new ApiError('Author not found', 404)

interface SlugResolution {
  slug: string
  id: string
  error: AuthorArchiveErrorState | null
}

const isMissingAuthor = (error: unknown) =>
  error instanceof ApiError && (error.status === 400 || error.status === 404)

const parsePage = (value: string | null) => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

const mapPageError = (error: unknown): AuthorArchiveErrorState => {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return {
        statusCode: error.status,
        title: 'Invalid author',
        description: 'The author identifier is invalid.',
      }
    }

    if (error.status === 404) {
      return {
        statusCode: error.status,
        title: 'Author not found',
        description: 'This author page does not exist or is no longer available.',
      }
    }

    if (error.status >= 500) {
      return {
        statusCode: error.status,
        title: 'Could not load this author page',
        description: 'Please try again in a moment.',
      }
    }
  }

  return {
    title: 'Could not load this author page',
    description: error instanceof Error ? error.message : 'Please try again in a moment.',
  }
}

const mapPostsError = (error: unknown): AuthorArchiveErrorState => {
  if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
    return mapPageError(error)
  }

  return {
    statusCode: error instanceof ApiError ? error.status : undefined,
    title: "Could not load this author's blogs",
    description: 'Please try again, or browse another author.',
  }
}

export const useAuthorArchive = (pageSize: number = DEFAULT_PAGE_SIZE) => {
  const { authorName } = useParams<{ authorName: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const { search, hash } = useLocation()
  const navigate = useNavigate()
  // The profile is kept with the id it was loaded for, so a profile fetched for
  // one author is never paired with the id of the author the route has moved to.
  const [loadedProfile, setLoadedProfile] = useState<{
    id: string
    profile: AuthorArchiveUser
  } | null>(null)
  const [postsPage, setPostsPage] = useState<AuthorPostsPage | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [postsLoading, setPostsLoading] = useState(true)
  const [profileErrorState, setProfileErrorState] = useState<AuthorArchiveErrorState | null>(null)
  const [postsPageErrorState, setPostsPageErrorState] = useState<AuthorArchiveErrorState | null>(
    null,
  )
  const [postsErrorState, setPostsErrorState] = useState<AuthorArchiveErrorState | null>(null)
  const [postsRequestVersion, setPostsRequestVersion] = useState(0)
  const [slugResolution, setSlugResolution] = useState<SlugResolution | null>(null)
  // The segment whose decoded id turned out to be unknown, so it is read as a
  // legacy slug instead. A decoded id is only a candidate (see
  // `parseAuthorRouteSegment`).
  const [fallbackSegment, setFallbackSegment] = useState<string | undefined>()

  const currentPage = useMemo(() => parsePage(searchParams.get('page')), [searchParams])
  const route = useMemo(() => parseAuthorRouteSegment(authorName), [authorName])
  const slugFallback = fallbackSegment !== undefined && fallbackSegment === authorName
  // The id is a candidate while a slug fallback is still possible for it.
  const isCandidate = route?.form === 'code' && !slugFallback

  let directId = ''
  let slug = ''
  if (route?.form === 'legacy-id' || (route?.form === 'code' && !slugFallback)) {
    directId = route.id
  } else if (route?.form === 'legacy-slug') {
    slug = route.slug
  } else if (route?.form === 'code') {
    slug = route.fallbackSlug
  }

  const slugSettled = slugResolution?.slug === slug
  const resolvingAuthor = Boolean(slug) && !slugSettled
  const authorId = directId || (slugSettled && slugResolution ? slugResolution.id : '')
  const routeErrorState = !route
    ? mapPageError(NOT_FOUND_ERROR)
    : slugSettled && slugResolution
      ? slugResolution.error
      : null
  const pageErrorState = routeErrorState ?? profileErrorState ?? postsPageErrorState
  const profile = loadedProfile?.id === authorId ? loadedProfile.profile : null

  // The profile request reads these when it fails, long after it was made; a ref
  // keeps them current without re-running the request when only the segment changes.
  const routeRef = useRef({ isCandidate, authorName })
  useEffect(() => {
    routeRef.current = { isCandidate, authorName }
  })

  useEffect(() => {
    if (!slug) {
      return
    }

    let isCancelled = false

    void getBlogService()
      .resolveAuthorIdBySlug(slug)
      .then((id) => {
        if (!isCancelled) setSlugResolution({ slug, id, error: null })
      })
      .catch((error: unknown) => {
        if (!isCancelled) setSlugResolution({ slug, id: '', error: mapPageError(error) })
      })

    return () => {
      isCancelled = true
    }
  }, [slug])

  useEffect(() => {
    // Nothing to ask for until the slug has been turned into an id, and nothing
    // to report either - the resolver records its own failure.
    if (resolvingAuthor) {
      return
    }

    if (!authorId) {
      setLoadedProfile(null)
      setPostsPage(null)
      setProfileLoading(false)
      setPostsLoading(false)
      return
    }

    let isCancelled = false

    setLoadedProfile(null)
    setProfileLoading(true)
    setProfileErrorState(null)
    setPostsPageErrorState(null)
    setPostsErrorState(null)

    void getBlogService()
      .getPublicAuthorProfile(authorId)
      .then((data) => {
        if (isCancelled) return
        setLoadedProfile({ id: authorId, profile: data })
      })
      .catch((error: unknown) => {
        if (isCancelled) return
        setLoadedProfile(null)

        if (routeRef.current.isCandidate && isMissingAuthor(error)) {
          // The last word of a legacy slug can decode by accident; ask again as a slug.
          setFallbackSegment(routeRef.current.authorName)
          return
        }

        setProfileErrorState(mapPageError(error))
      })
      .finally(() => {
        if (!isCancelled) {
          setProfileLoading(false)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [authorId, resolvingAuthor])

  useEffect(() => {
    if (!profile || !authorName) {
      return
    }

    const target = authorCanonicalRedirect(authorName, authorId, profile.name, `${search}${hash}`)
    if (target) {
      navigate(target, { replace: true })
    }
  }, [authorId, authorName, hash, navigate, profile, search])

  useEffect(() => {
    if (resolvingAuthor || !authorId) {
      return
    }

    let isCancelled = false

    setPostsPage(null)
    setPostsLoading(true)
    setPostsPageErrorState(null)
    setPostsErrorState(null)

    void getBlogService()
      .getPublicAuthorPosts(authorId, currentPage, pageSize)
      .then((data) => {
        if (isCancelled) return
        setPostsPage(data)
      })
      .catch((error: unknown) => {
        if (isCancelled) return

        const mappedError = mapPostsError(error)

        // For a candidate id the profile request decides whether the author is
        // missing, because it may still fall back to a slug.
        if (!isCandidate && (mappedError.statusCode === 400 || mappedError.statusCode === 404)) {
          setPostsPageErrorState(mappedError)
          return
        }

        setPostsErrorState(mappedError)
      })
      .finally(() => {
        if (!isCancelled) {
          setPostsLoading(false)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [authorId, currentPage, pageSize, postsRequestVersion, resolvingAuthor])

  const setPage = useCallback(
    (page: number) => {
      const nextPage = Math.max(1, page)
      const nextSearchParams = new URLSearchParams(searchParams)

      if (nextPage === 1) {
        nextSearchParams.delete('page')
      } else {
        nextSearchParams.set('page', String(nextPage))
      }

      setSearchParams(nextSearchParams)
    },
    [searchParams, setSearchParams],
  )

  const retryPosts = useCallback(() => {
    setPostsRequestVersion((value) => value + 1)
  }, [])

  const archive = useMemo<AuthorArchiveData | null>(() => {
    if (!profile) {
      return null
    }

    return {
      user: profile,
      posts: postsPage?.posts || [],
      page: postsPage?.page || currentPage,
      limit: postsPage?.limit || pageSize,
      total: postsPage?.total || 0,
    }
  }, [currentPage, pageSize, postsPage, profile])

  const totalPages = postsPage ? Math.max(1, Math.ceil(postsPage.total / postsPage.limit)) : 1

  return {
    archive,
    authorId,
    currentPage,
    totalPages,
    // Resolving the slug is part of loading the page, not a state of its own:
    // until it finishes there is no profile to show and no reason to say so.
    profileLoading: profileLoading || resolvingAuthor,
    postsLoading: postsLoading || resolvingAuthor,
    pageErrorState,
    postsErrorState,
    setPage,
    retryPosts,
  }
}
