import type { PublicPostRecord } from '../../core/types/blog.types'

/** One image of the source, as `POST /posts/import/*` reports it. */
export interface ApiImportImage {
  source_url: string
  status: 'imported' | 'skipped'
  /** Set only when `status` is `skipped`; a value the client may not know yet. */
  reason: string | null
  media_id: number | null
}

/** The 201 body's `data`, once validated. The post is a draft of the caller. */
export interface ApiImportResult {
  post: PublicPostRecord
  images: ApiImportImage[]
}

export interface ImportSkippedImage {
  sourceUrl: string
  /** One of the reasons this client has a sentence for, else `unknown`. */
  reason: string
}

/**
 * What the editor shows once after an import. It travels in the router state of the navigation to
 * the editor and is validated again on the way in (`isImportReport`): history state is not trusted.
 */
export interface ImportReport {
  postId: number
  /** The host of the link, or the file name. Shown as text. */
  sourceLabel: string
  /** At most 20, in the server's order. */
  skipped: ImportSkippedImage[]
  /** All the images that were skipped, which can be more than `skipped` lists. */
  skippedCount: number
  importedCount: number
}
