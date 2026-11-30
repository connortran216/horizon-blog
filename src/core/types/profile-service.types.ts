import { User } from './common.types'
import { UserProfile, ProfileTheme } from './profile.types'
import type { LanguagePriority } from '../utils/language-priority'

export interface ProfileUpdateInput {
  name?: string
  bio?: string
  website?: string
  location?: string
}

export interface PreferencesUpdateInput {
  preferredLanguage?: LanguagePriority
  theme?: ProfileTheme
  topicSlugs?: string[]
  completeOnboarding?: boolean
}

export interface IProfileService {
  getCurrentProfile(): Promise<UserProfile>
  updateCurrentProfile(
    currentProfile: UserProfile,
    updates: ProfileUpdateInput,
  ): Promise<UserProfile>
  /** Writes only the preference fields given; never an empty or out-of-set value. */
  updatePreferences(input: PreferencesUpdateInput): Promise<UserProfile>
  uploadAvatar(file: File): Promise<UserProfile>
  removeAvatar(): Promise<void>
  validateAvatarFile(file: File): void
  toAuthUser(profile: UserProfile): User
}
