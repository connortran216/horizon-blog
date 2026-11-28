import { BlogPostSummariesPage, BlogPostSummary, PublicAuthor } from '../../core/types/blog.types'

export interface AuthorArchiveData {
  user: PublicAuthor
  posts: BlogPostSummary[]
  page: number
  limit: number
  total: number
}
export type AuthorArchiveUser = PublicAuthor
export type AuthorPostsPage = BlogPostSummariesPage

export interface AuthorArchiveErrorState {
  statusCode?: number
  title: string
  description: string
}
