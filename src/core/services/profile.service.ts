import { ApiError } from './api.service'
import { IProfileRepository } from '../types/profile-repository.types'
import {
  IProfileService,
  PreferencesUpdateInput,
  ProfileUpdateInput,
} from '../types/profile-service.types'
import { isTopicSlug } from '../utils/public-topic-path.mjs'
import { User } from '../types/common.types'
import {
  ALLOWED_AVATAR_MIME_TYPES,
  AVATAR_UPLOAD_LIMIT_BYTES,
  UpdateUserProfileRequest,
  UserProfile,
} from '../types/profile.types'

export const MAX_TOPICS_OF_INTEREST = 10
const LANGUAGES = ['both', 'en', 'vi']
const THEMES = ['light', 'dark']

const EDITABLE_PROFILE_FIELDS: (keyof ProfileUpdateInput)[] = ['name', 'bio', 'website', 'location']

/**
 * Profile service
 * Handles profile business logic and delegates network access to repository.
 */
export class ProfileService implements IProfileService {
  private repository: IProfileRepository

  constructor(repository: IProfileRepository) {
    this.repository = repository
  }

  async getCurrentProfile(): Promise<UserProfile> {
    const result = await this.repository.getCurrentProfile()
    if (!result.success || !result.data) {
      if (result.statusCode) {
        throw new ApiError(result.error || 'Failed to fetch current profile', result.statusCode)
      }

      throw new Error(result.error || 'Failed to fetch current profile')
    }

    return result.data
  }

  async updateCurrentProfile(
    currentProfile: UserProfile,
    updates: ProfileUpdateInput,
  ): Promise<UserProfile> {
    const payload = this.buildChangedFieldsPayload(currentProfile, updates)

    if (Object.keys(payload).length === 0) {
      return currentProfile
    }

    const result = await this.repository.updateCurrentProfile(payload)
    if (!result.success || !result.data) {
      if (result.statusCode) {
        throw new ApiError(result.error || 'Failed to update current profile', result.statusCode)
      }

      throw new Error(result.error || 'Failed to update current profile')
    }

    return result.data
  }

  async updatePreferences(input: PreferencesUpdateInput): Promise<UserProfile> {
    const payload: UpdateUserProfileRequest = {}

    if (input.preferredLanguage !== undefined) {
      if (!LANGUAGES.includes(input.preferredLanguage)) {
        throw new RangeError('Language order must be both, en or vi')
      }
      payload.preferred_language = input.preferredLanguage
    }
    if (input.theme !== undefined) {
      if (!THEMES.includes(input.theme)) {
        throw new RangeError('Theme must be light or dark')
      }
      payload.theme = input.theme
    }
    if (input.topicSlugs !== undefined) {
      if (input.topicSlugs.length > MAX_TOPICS_OF_INTEREST) {
        throw new RangeError(`Choose at most ${MAX_TOPICS_OF_INTEREST} topics`)
      }
      if (!input.topicSlugs.every(isTopicSlug)) {
        throw new RangeError('A topic slug is not valid')
      }
      payload.topic_slugs = input.topicSlugs
    }
    if (input.completeOnboarding === true) {
      payload.complete_onboarding = true
    }

    if (Object.keys(payload).length === 0) {
      throw new RangeError('Nothing to save')
    }

    const result = await this.repository.updateCurrentProfile(payload)
    if (!result.success || !result.data) {
      if (result.statusCode !== undefined) {
        throw new ApiError(result.error || 'Failed to save preferences', result.statusCode)
      }

      throw new Error(result.error || 'Failed to save preferences')
    }

    return result.data
  }

  async uploadAvatar(file: File): Promise<UserProfile> {
    this.validateAvatarFile(file)

    const result = await this.repository.uploadAvatar(file)
    if (!result.success || !result.data) {
      if (result.statusCode) {
        throw new ApiError(result.error || 'Failed to upload avatar', result.statusCode)
      }

      throw new Error(result.error || 'Failed to upload avatar')
    }

    return result.data
  }

  async removeAvatar(): Promise<void> {
    const result = await this.repository.removeAvatar()
    if (!result.success) {
      if (result.statusCode) {
        throw new ApiError(result.error || 'Failed to remove avatar', result.statusCode)
      }

      throw new Error(result.error || 'Failed to remove avatar')
    }
  }

  validateAvatarFile(file: File): void {
    if (
      !ALLOWED_AVATAR_MIME_TYPES.includes(file.type as (typeof ALLOWED_AVATAR_MIME_TYPES)[number])
    ) {
      throw new Error('Use JPG/PNG')
    }

    if (file.size > AVATAR_UPLOAD_LIMIT_BYTES) {
      throw new Error('Max 5MB')
    }
  }

  toAuthUser(profile: UserProfile): User {
    return {
      id: profile.id,
      username: profile.name,
      email: profile.email,
      avatar: profile.avatarUrl,
      bio: profile.bio,
      website: profile.website,
      location: profile.location,
      preferredLanguage: profile.preferredLanguage,
      theme: profile.theme,
      onboardedAt: profile.onboardedAt,
      topicsOfInterest: profile.topicsOfInterest,
      authorization: profile.authorization,
    }
  }

  private buildChangedFieldsPayload(
    currentProfile: UserProfile,
    updates: ProfileUpdateInput,
  ): UpdateUserProfileRequest {
    const payload: UpdateUserProfileRequest = {}

    EDITABLE_PROFILE_FIELDS.forEach((field) => {
      const nextValue = updates[field]
      if (nextValue === undefined) {
        return
      }

      const normalizedCurrent = (currentProfile[field] || '').trim()
      const normalizedNext = nextValue.trim()

      if (normalizedNext !== normalizedCurrent) {
        payload[field] = normalizedNext
      }
    })

    return payload
  }
}

export const createProfileServiceInstance = (repository: IProfileRepository): ProfileService =>
  new ProfileService(repository)
