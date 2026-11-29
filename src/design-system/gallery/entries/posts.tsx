/**
 * Horizon Design System v2 - post discovery entries.
 */

import { useRef, useState } from 'react'
import { Box } from '@chakra-ui/react'

import {
  AuthorIdentity,
  FeaturedStory,
  FilterBar,
  Pagination,
  PostCard,
  PostMetadata,
  PostRow,
  SignatureStory,
  clearQuery,
  emptyFilterState,
  removeFilterTag,
  toggleTag,
  type FilterFacet,
  type FilterState,
} from '../../index'
import { space } from '../../../theme/tokens'
import {
  sampleAuthor,
  sampleAuthorWithoutAvatar,
  sampleFilterTags,
  samplePostInVietnamese,
  samplePostWithLinkedTags,
  samplePostWithTopic,
  sampleSortOptions,
} from '../../patterns/posts/fixtures'
import { useGallery } from '../GalleryContext'
import { samplePostInSeries, samplePostWithManyTags, samplePostWithoutMedia } from '../content'
import { type EntryRenderer } from './support'

function AuthorIdentityEntry({ state }: { readonly state: string }) {
  if (state === 'initials only') {
    return <AuthorIdentity author={sampleAuthorWithoutAvatar} size="md" />
  }

  if (state === 'unknown author') {
    return <AuthorIdentity author={null} size="md" />
  }

  return (
    <Box display="flex" flexDirection="column" gap={space[3]}>
      <AuthorIdentity author={sampleAuthor} size="sm" />
      <AuthorIdentity author={sampleAuthor} size="md" />
    </Box>
  )
}

function PostMetadataEntry({ state }: { readonly state: string }) {
  const gallery = useGallery()
  const post =
    state === 'inside a Series'
      ? samplePostInSeries
      : state === 'language label'
        ? samplePostInVietnamese
        : gallery.post

  return <PostMetadata metadata={post.metadata} withAuthorAvatar showSeries />
}

function SignatureStoryEntry({ state }: { readonly state: string }) {
  const gallery = useGallery()

  return (
    <SignatureStory
      post={state === 'with topic' ? samplePostWithTopic : gallery.post}
      label="Latest"
      coverFit={state === 'complete artwork' ? 'contain' : undefined}
    />
  )
}

function FeaturedStoryEntry({ state }: { readonly state: string }) {
  const gallery = useGallery()

  return (
    <FeaturedStory
      post={state === 'with topic' ? samplePostWithTopic : gallery.post}
      label="Featured"
    />
  )
}

function PostCardEntry({ state }: { readonly state: string }) {
  const gallery = useGallery()

  if (state === 'no artwork') {
    return <PostCard post={samplePostWithoutMedia} />
  }

  if (state === 'many tags') {
    return <PostCard post={samplePostWithManyTags} />
  }

  if (state === 'linked tags') {
    return <PostCard post={samplePostWithLinkedTags} />
  }

  if (state === 'with topic') {
    return <PostCard post={samplePostWithTopic} label="Most read" />
  }

  if (state === 'language label') {
    return <PostCard post={samplePostInVietnamese} />
  }

  /* `coverFit="contain"`: artwork whose composition must not be cut. */
  if (state === 'complete cover') {
    return <PostCard post={gallery.post} coverFit="contain" />
  }

  return <PostCard post={gallery.post} />
}

function PostRowEntry({ state }: { readonly state: string }) {
  const gallery = useGallery()

  return (
    <Box display="flex" flexDirection="column" gap={space[3]}>
      {gallery.posts.slice(0, 3).map((post) => (
        <PostRow key={post.id} post={post} compact={state === 'compact'} />
      ))}
    </Box>
  )
}

const SAMPLE_FACET_DEFAULTS = { topic: '', language: '' }

/** Topic and Language selects, as /blog draws them next to the sort select. */
const sampleFacets = (values: Record<string, string>): FilterFacet[] => [
  {
    id: 'topic',
    label: 'Filter by topic',
    value: values.topic,
    options: [
      { value: '', label: 'Any topic' },
      { value: 'engineering', label: 'Engineering' },
      { value: 'design', label: 'Design' },
    ],
    chipLabel: 'Topic: Engineering',
    removeLabel: 'Remove the Engineering topic filter',
  },
  {
    id: 'language',
    label: 'Filter by language',
    value: values.language,
    options: [
      { value: '', label: 'Any language' },
      { value: 'en', label: 'English only' },
      { value: 'vi', label: 'Vietnamese only' },
    ],
    chipLabel: 'Language: English only',
    removeLabel: 'Remove the language filter',
  },
]

function FilterBarEntry({ state }: { readonly state: string }) {
  const [filters, setFilters] = useState<FilterState>(
    state === 'filters active'
      ? { query: 'sample', selectedTags: ['networking'] }
      : state === 'sort disabled'
        ? { query: 'sample', selectedTags: [] }
        : emptyFilterState,
  )
  const [sort, setSort] = useState<string>('newest')
  const hasFacets = state === 'with filters' || state === 'sort disabled'
  const [facetValues, setFacetValues] = useState<Record<string, string>>(
    state === 'with filters'
      ? { topic: 'engineering', language: 'en' }
      : SAMPLE_FACET_DEFAULTS,
  )

  return (
    <FilterBar
      state={filters}
      tags={state === 'loading tags' || state === 'tags failed' ? [] : sampleFilterTags}
      isLoading={state === 'loading tags'}
      error={state === 'tags failed' ? 'The sample topic list could not be loaded.' : null}
      onRetry={() => undefined}
      onQueryChange={(query) => setFilters((current) => ({ ...current, query }))}
      onToggleTag={(tag) => setFilters((current) => toggleTag(current, tag))}
      onRemoveTag={(tag) => setFilters((current) => removeFilterTag(current, tag))}
      onClearQuery={() => setFilters((current) => clearQuery(current))}
      onClearAll={() => {
        setFilters(emptyFilterState)
        setFacetValues(SAMPLE_FACET_DEFAULTS)
      }}
      sortOptions={sampleSortOptions}
      sortValue={sort}
      onSortChange={setSort}
      sortDisabledHint={
        state === 'sort disabled' ? 'Search results are ordered by relevance.' : undefined
      }
      facets={hasFacets ? sampleFacets(facetValues) : undefined}
      onFacetChange={(id, value) => setFacetValues((current) => ({ ...current, [id]: value }))}
      onRemoveFacet={(id) => setFacetValues((current) => ({ ...current, [id]: '' }))}
    />
  )
}

function PaginationEntry({ state }: { readonly state: string }) {
  const [page, setPage] = useState(state === 'first page' ? 1 : 4)
  // The gallery has no list above the pager, so the pager itself is the region
  // it moves the reader to - enough to exercise the focus move on its own.
  const regionRef = useRef<HTMLElement>(null)

  return (
    <Pagination
      ref={regionRef}
      page={page}
      pageSize={10}
      totalItems={94}
      onPageChange={setPage}
      regionRef={regionRef}
      compact={state === 'compact'}
    />
  )
}

export const postEntries = {
  AuthorIdentity: AuthorIdentityEntry,
  PostMetadata: PostMetadataEntry,
  SignatureStory: SignatureStoryEntry,
  FeaturedStory: FeaturedStoryEntry,
  PostCard: PostCardEntry,
  PostRow: PostRowEntry,
  FilterBar: FilterBarEntry,
  Pagination: PaginationEntry,
} satisfies Record<string, EntryRenderer>
