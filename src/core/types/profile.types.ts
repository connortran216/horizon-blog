/**
 * Profile domain and API types
 */

import type { LanguagePriority } from '../utils/language-priority'

export type ProfileTheme = 'light' | 'dark'

export interface ProfileTopicRef {
  slug: string
  name: string
}

export interface ApiUserProfile {
  id: number
  name: string
  email: string
  bio?: string | null
  website?: string | null
  location?: string | null
  avatar_url?: string | null
  preferred_language?: string
  theme?: string | null
  /** Absent on a backend without onboarding; null until onboarding is finished or skipped. */
  onboarded_at?: string | null
  topics_of_interest?: { slug?: string; name?: string }[] | null
  authorization?: AuthorizationContext
}

export interface ApiUserProfileResponse {
  data: ApiUserProfile
  message: string
}

export interface UserProfile {
  id: number
  name: string
  email: string
  bio?: string
  website?: string
  location?: string
  avatarUrl?: string
  preferredLanguage: LanguagePriority
  theme: ProfileTheme | null
  /** undefined = the key was absent (older backend); null = not onboarded yet. */
  onboardedAt?: string | null
  topicsOfInterest: ProfileTopicRef[]
  authorization?: AuthorizationContext
}

export interface UpdateUserProfileRequest {
  name?: string
  bio?: string
  website?: string
  location?: string
  preferred_language?: LanguagePriority
  theme?: ProfileTheme
  topic_slugs?: string[]
  complete_onboarding?: true
}

export const AVATAR_UPLOAD_LIMIT_BYTES = 5 * 1024 * 1024
export const ALLOWED_AVATAR_MIME_TYPES = ['image/jpeg', 'image/png'] as const
import { AuthorizationContext } from '../authorization/authorization'
