/**
 * Common types and interfaces used across the application
 */

import { AuthorizationContext } from '../authorization/authorization'
import type { LanguagePriority } from '../utils/language-priority'

// Base entity interface for all domain objects
export interface BaseEntity {
  id: string
  createdAt: string
  updatedAt: string
}

// User profile information
export interface User {
  id: number
  username: string
  avatar?: string
  email?: string
  bio?: string
  website?: string
  location?: string
  preferredLanguage?: LanguagePriority
  theme?: 'light' | 'dark' | null
  /** undefined = not known (auth-service user or older backend); null = not onboarded yet. */
  onboardedAt?: string | null
  topicsOfInterest?: { slug: string; name: string }[]
  authorization?: AuthorizationContext
}

// Author information for blog posts
export interface Author {
  id?: number
  username: string
  avatar?: string
}

// Application error types
export interface AppError {
  code: string
  message: string
  details?: Record<string, unknown>
}

// API response wrapper
export interface ApiResponse<T> {
  data: T
  success: boolean
  error?: AppError
}

// Pagination parameters
export interface PaginationParams {
  page: number
  limit: number
}

// Paginated response
export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  limit: number
  hasNext: boolean
  hasPrev: boolean
}

// Search and filter parameters
export interface SearchParams {
  query?: string
  tags?: string[]
  author?: string
}

// Sort options
export interface SortOptions {
  field: string
  direction: 'asc' | 'desc'
}
