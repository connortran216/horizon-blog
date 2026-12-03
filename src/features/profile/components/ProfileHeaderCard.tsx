/**
 * The identity block at the top of the author workspace.
 *
 * `ProfileHeader` owns the arrangement and `AvatarEditor` owns the portrait and
 * its controls, so this file is now the adapter between them and
 * `useProfileData`: it names the two counts, decides which owner controls exist,
 * and hands the upload straight back to the hook.
 *
 * What went with the legacy card: the hand-written `rgba()` border and shadow,
 * the two stacked radial gradients, and the avatar menu. The menu's trigger was
 * an `unstyled` Chakra `Button` wrapping the portrait, and the file input it
 * drove was `display="none"` - which takes the input out of the accessibility
 * tree entirely, so the only keyboard route to changing a picture was through a
 * menu that existed to work around that. `AvatarEditor` keeps a real, visually
 * hidden `input[type=file]` and a real button, so the control is reachable
 * without the menu. The menu's other item, "View avatar", survives as its own
 * button beside it.
 *
 * Who may write is still decided by `can(profile?.authorization, ...)`, exactly
 * where it was decided before. `ProfileHeader` takes the resulting controls as a
 * slot; it is not told the permission and cannot infer one.
 */

import { FiArrowRight, FiCpu, FiDownload, FiEdit3, FiMaximize2, FiSliders } from 'react-icons/fi'

import {
  ActionLink,
  AvatarEditor,
  Button,
  ProfileHeader,
  Stack,
  type ProfileStat,
} from '../../../design-system'
import { can } from '../../../core/authorization/authorization'
import { UserProfile } from '../../../core/types/profile.types'

/** What the backend accepts for an avatar. Mirrored on the input's own filter. */
const ACCEPTED_AVATAR_TYPES = ['image/jpeg', 'image/png'] as const

interface ProfileHeaderCardProps {
  profile: UserProfile | null
  profileName: string
  avatarSrc?: string
  profileLoading: boolean
  isUploadingAvatar: boolean
  /** Why the last avatar upload failed. Shown under the portrait, as written. */
  avatarUploadError?: string
  articleCount: number
  /** Drafts with a publication time. Omitted, the header states two counts. */
  scheduledCount?: number
  draftCount: number
  /** The owner's Series. Omitted - no grant, or not loaded - the count is not stated. */
  seriesCount?: number
  onOpenProfileEditor: () => void
  /** Opens the reading preferences dialog (topics, language order, theme). */
  onOpenReadingPreferences: () => void
  /** The owner's AI agent connections page; the link is offered when this is given. */
  aiAgentsPath?: string
  onOpenAvatarPreview: () => void
  onSelectAvatarFile: (file: File) => void
}

const ProfileHeaderCard = ({
  profile,
  profileName,
  avatarSrc,
  profileLoading,
  isUploadingAvatar,
  avatarUploadError,
  articleCount,
  scheduledCount,
  draftCount,
  seriesCount,
  onOpenProfileEditor,
  onOpenReadingPreferences,
  onOpenAvatarPreview,
  onSelectAvatarFile,
  aiAgentsPath,
}: ProfileHeaderCardProps) => {
  const canWrite = can(profile?.authorization, 'content:manage:own')

  const stats: ProfileStat[] = [
    {
      label: 'Blogs',
      value: String(articleCount),
      detail: 'Blogs currently live on the site.',
    },
    ...(scheduledCount === undefined
      ? []
      : [
          {
            label: 'Scheduled',
            value: String(scheduledCount),
            detail: 'Drafts with a publication time set.',
          },
        ]),
    {
      label: 'Drafts',
      value: String(draftCount),
      detail: 'Blogs still being refined before publishing.',
    },
    ...(seriesCount === undefined
      ? []
      : [
          {
            label: 'Series',
            value: String(seriesCount),
            detail: 'Blogs grouped into an order for readers.',
          },
        ]),
  ]

  return (
    <ProfileHeader
      layout="workspace"
      eyebrow="Author workspace"
      isLoading={profileLoading}
      profile={{
        name: profileName,
        avatarUrl: avatarSrc ?? null,
        bio: profile?.bio,
        email: profile?.email,
        location: profile?.location,
        website: profile?.website,
      }}
      stats={stats}
      avatarSlot={
        <Stack gap={2} alignItems="stretch">
          <AvatarEditor
            presentation="workspace"
            name={profileName}
            src={avatarSrc ?? null}
            acceptedTypes={ACCEPTED_AVATAR_TYPES}
            isUploading={isUploadingAvatar}
            uploadError={avatarUploadError}
            isDisabled={profileLoading}
            onSelectFile={onSelectAvatarFile}
          />
          {/*
            The legacy menu's "View avatar". A button rather than a menu item
            because it is one action, and absent when there is no picture to
            open: a disabled button here would only say "nothing to see".
          */}
          {avatarSrc ? (
            <Button
              tone="quiet"
              size="md"
              iconStart={<FiMaximize2 aria-hidden="true" />}
              onClick={onOpenAvatarPreview}
              alignSelf="flex-start"
            >
              View full size
            </Button>
          ) : null}
        </Stack>
      }
      identityAction={
        <Stack direction="row" gap={4} flexWrap="wrap">
          <Button
            tone="link"
            size="md"
            iconStart={<FiEdit3 aria-hidden="true" />}
            isDisabled={profileLoading}
            onClick={onOpenProfileEditor}
            alignSelf="flex-start"
            data-profile-action="edit"
          >
            Edit profile
          </Button>
          <Button
            tone="link"
            size="md"
            iconStart={<FiSliders aria-hidden="true" />}
            isDisabled={profileLoading}
            onClick={onOpenReadingPreferences}
            alignSelf="flex-start"
            data-profile-action="reading-preferences"
          >
            Reading preferences
          </Button>
          {aiAgentsPath ? (
            <ActionLink
              to={aiAgentsPath}
              standalone
              iconStart={<FiCpu aria-hidden="true" />}
              data-profile-action="ai-agents"
            >
              AI agent connections
            </ActionLink>
          ) : null}
        </Stack>
      }
      actions={
        canWrite ? (
          <Stack direction="row" gap={4} flexWrap="wrap" collapseAt={undefined} align="center">
            <ActionLink
              to="/blog-editor"
              weight="primary"
              iconStart={<FiEdit3 aria-hidden="true" />}
              iconEnd={<FiArrowRight aria-hidden="true" />}
            >
              Write a blog
            </ActionLink>
            <ActionLink
              to="/blog-editor/import"
              standalone
              iconStart={<FiDownload aria-hidden="true" />}
              data-profile-action="import"
            >
              Import a post
            </ActionLink>
          </Stack>
        ) : null
      }
    />
  )
}

export default ProfileHeaderCard
