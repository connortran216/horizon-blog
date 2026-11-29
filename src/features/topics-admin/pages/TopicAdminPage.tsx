/**
 * Topic administration, `/admin/topics`.
 *
 * Same rule as the access page: nothing shows as applied before the response
 * that says so. Hiding asks first through `DestructiveAction` (it is
 * reversible, so the copy says so); showing is one click. Focus is managed by
 * hand, because rows and panels appear and disappear: opening Edit lands on
 * its heading, closing it returns to that row's Edit button, a successful add
 * lands on the notice, and the hide confirmation returns to its Hide button.
 */

import { useEffect, useRef, useState } from 'react'
import { Box } from '@chakra-ui/react'

import {
  ContentContainer,
  DestructiveAction,
  EmptyState,
  ErrorState,
  Eyebrow,
  Heading,
  PageLoading,
  PermissionState,
  RetryAction,
  Section,
  Stack,
  Text,
} from '../../../design-system'
import { componentTokens } from '../../../theme/tokens'
import TopicForm from '../components/TopicForm'
import TopicTable from '../components/TopicTable'
import { changedFields, type TopicDraft } from '../topics-admin.logic'
import type { AdminTopic } from '../topics-admin.types'
import { useTopicAdmin } from '../useTopicAdmin'

const blogCount = (count: number): string => `${count} published ${count === 1 ? 'blog' : 'blogs'}`

const TopicAdminPage = () => {
  const {
    topics,
    loading,
    listError,
    listDenied,
    reload,
    pendingId,
    notice,
    mutationError,
    clearMutationError,
    createTopic,
    updateTopic,
    setHidden,
  } = useTopicAdmin()
  const [editingId, setEditingId] = useState<number | null>(null)
  const [hidingId, setHidingId] = useState<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const noticeRef = useRef<HTMLDivElement>(null)
  const editHeadingRef = useRef<HTMLHeadingElement>(null)
  const confirmRef = useRef<HTMLDivElement>(null)
  // What should receive focus once the next render has put it on screen.
  const pendingFocus = useRef<string | null>(null)

  useEffect(() => {
    const target = pendingFocus.current
    if (target === null) return
    pendingFocus.current = null
    if (target === 'notice') noticeRef.current?.focus()
    else if (target === 'edit-heading') editHeadingRef.current?.focus()
    else if (target === 'confirm') confirmRef.current?.focus()
    else rootRef.current?.querySelector<HTMLElement>(`[data-topic-action="${target}"]`)?.focus()
  })

  const editing = topics.find((topic) => topic.id === editingId) ?? null
  const hiding = topics.find((topic) => topic.id === hidingId) ?? null

  if (loading) {
    return <PageLoading task="topics" />
  }

  if (listError !== null && topics.length === 0) {
    return (
      <ContentContainer>
        <Section density="comfortable">
          {listDenied ? (
            <PermissionState
              deniedAction="manage topics"
              detail="Ask an administrator to grant the taxonomy:manage permission."
            />
          ) : (
            <ErrorState failedAction="load the topics">
              <RetryAction failedAction="load the topics" onRetry={() => void reload()} />
            </ErrorState>
          )}
        </Section>
      </ContentContainer>
    )
  }

  const handleCreate = async (draft: TopicDraft): Promise<boolean> => {
    const accepted = await createTopic(draft)
    if (accepted) pendingFocus.current = 'notice'
    return accepted
  }

  const handleEditOpen = (topic: AdminTopic) => {
    clearMutationError()
    setHidingId(null)
    setEditingId(topic.id)
    pendingFocus.current = 'edit-heading'
  }

  const handleEditClose = (topicId: number) => {
    setEditingId(null)
    clearMutationError()
    pendingFocus.current = `edit-${topicId}`
  }

  const handleEditSubmit = async (topic: AdminTopic, draft: TopicDraft): Promise<boolean> => {
    const patch = changedFields(topic, draft)
    if (patch === null) return false
    const accepted = await updateTopic(topic.id, patch)
    if (accepted) {
      setEditingId(null)
      pendingFocus.current = `edit-${topic.id}`
    }
    return accepted
  }

  const handleReload = () => {
    setEditingId(null)
    clearMutationError()
    void reload()
  }

  const handleHideOpen = (topic: AdminTopic) => {
    clearMutationError()
    setEditingId(null)
    setHidingId(topic.id)
    pendingFocus.current = 'confirm'
  }

  const handleHideConfirm = async (topic: AdminTopic) => {
    const accepted = await setHidden(topic.id, true)
    if (accepted) {
      setHidingId(null)
      pendingFocus.current = `toggle-${topic.id}`
    }
  }

  const handleHideCancel = (topicId: number) => {
    setHidingId(null)
    clearMutationError()
    pendingFocus.current = `toggle-${topicId}`
  }

  const handleShow = (topic: AdminTopic) => {
    clearMutationError()
    void setHidden(topic.id, false)
  }

  const errorFor = (target: number | 'create') =>
    mutationError !== null && mutationError.topicId === target ? mutationError : null
  // A failed Show has no panel of its own, so its reason is shown on the page.
  const rowError =
    mutationError !== null &&
    mutationError.topicId !== 'create' &&
    mutationError.topicId !== editingId &&
    mutationError.topicId !== hidingId
      ? mutationError
      : null

  return (
    <ContentContainer>
      <Box ref={rootRef}>
        <Section density="comfortable">
          <Stack gap={4} maxW="3xl">
            <Eyebrow as="p">Administration</Eyebrow>
            <Heading as="h1" recipe="pageTitle">
              Topics
            </Heading>
            <Text recipe="body" color="text.secondary">
              Topics group blogs by subject. Each published blog is given one topic automatically,
              using the descriptions below. Hidden topics leave the topic rows, filters and sitemap,
              but their pages and blogs stay online.
            </Text>
          </Stack>
        </Section>

        <Section density="compact">
          <Stack gap={8}>
            <Box
              ref={noticeRef}
              tabIndex={-1}
              role="status"
              aria-live="polite"
              outline="none"
              hidden={notice === null}
            >
              {notice === null ? null : <Text recipe="body">{notice}</Text>}
            </Box>

            {rowError === null ? null : (
              <Text recipe="metadata" role="alert" color={componentTokens.field.invalidText}>
                {rowError.message}
              </Text>
            )}

            {topics.length === 0 ? (
              <EmptyState subject="topics" nextAction="Add the first topic below." />
            ) : null}

            {editing ? (
              <TopicForm
                key={editing.id}
                mode="edit"
                topic={editing}
                headingRef={editHeadingRef}
                isSaving={pendingId === editing.id}
                serverError={errorFor(editing.id)}
                onSubmit={(draft) => handleEditSubmit(editing, draft)}
                onCancel={() => handleEditClose(editing.id)}
                onReload={handleReload}
              />
            ) : null}

            {hiding ? (
              <Box ref={confirmRef} tabIndex={-1} outline="none">
                <DestructiveAction
                  action={`Hide ${hiding.name}`}
                  subject={`${hiding.name} has ${blogCount(hiding.post_count)}`}
                  consequence="It leaves the topic rows, the /blog filter and the sitemap, and new blogs are no longer given this topic. Its page and its blogs stay online. You can show it again at any time."
                  isReversible
                  isSubmitting={pendingId === hiding.id}
                  error={errorFor(hiding.id)?.message}
                  onConfirm={() => void handleHideConfirm(hiding)}
                  onCancel={() => handleHideCancel(hiding.id)}
                />
              </Box>
            ) : null}

            {topics.length === 0 ? null : (
              <TopicTable
                topics={topics}
                pendingId={pendingId}
                onEdit={handleEditOpen}
                onHide={handleHideOpen}
                onShow={handleShow}
              />
            )}

            <TopicForm
              mode="create"
              isSaving={pendingId === 'create'}
              serverError={errorFor('create')}
              onSubmit={handleCreate}
            />
          </Stack>
        </Section>
      </Box>
    </ContentContainer>
  )
}

export default TopicAdminPage
