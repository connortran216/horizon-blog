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

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Box } from '@chakra-ui/react'

import {
  ContentContainer,
  DestructiveAction,
  EmptyState,
  ErrorState,
  Eyebrow,
  Heading,
  InlineLoading,
  PageLoading,
  PermissionState,
  RetryAction,
  Section,
  Stack,
  Text,
} from '../../../design-system'
import TopicForm from '../components/TopicForm'
import TopicTable from '../components/TopicTable'
import { changedFields, type TopicDraft } from '../topics-admin.logic'
import type { AdminTopic } from '../topics-admin.types'
import { CREATE_KEY, editKey, toggleKey, useTopicAdmin } from '../useTopicAdmin'

const blogCount = (count: number): string => `${count} published ${count === 1 ? 'blog' : 'blogs'}`

const TopicAdminPage = () => {
  const {
    topics,
    loading,
    reloading,
    listError,
    listDenied,
    reload,
    pending,
    errors,
    notice,
    clearError,
    clearNotice,
    createTopic,
    updateTopic,
    setHidden,
  } = useTopicAdmin()
  const [editingId, setEditingId] = useState<number | null>(null)
  const [hidingId, setHidingId] = useState<number | null>(null)
  // Which panel is open right now, readable from a request that finishes later.
  const editingRef = useRef<number | null>(null)
  const hidingRef = useRef<number | null>(null)
  const showEditing = (id: number | null) => {
    editingRef.current = id
    setEditingId(id)
  }
  const showHiding = (id: number | null) => {
    hidingRef.current = id
    setHidingId(id)
  }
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
    else if (target === 'confirm') {
      // The panel's own heading names it; it is focusable only for this.
      const heading = confirmRef.current?.querySelector<HTMLElement>('h2')
      heading?.setAttribute('tabindex', '-1')
      heading?.focus()
    } else rootRef.current?.querySelector<HTMLElement>(`[data-topic-action="${target}"]`)?.focus()
  })

  const editing = topics.find((topic) => topic.id === editingId) ?? null
  const hiding = topics.find((topic) => topic.id === hidingId) ?? null

  if (loading) {
    return <PageLoading task="topics" />
  }

  if (listDenied || (listError !== null && topics.length === 0)) {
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
    clearError(editKey(topic.id))
    clearNotice()
    showHiding(null)
    showEditing(topic.id)
    pendingFocus.current = 'edit-heading'
  }

  const handleEditClose = (topicId: number) => {
    showEditing(null)
    clearError(editKey(topicId))
    pendingFocus.current = `edit-${topicId}`
  }

  const handleEditSubmit = async (topic: AdminTopic, draft: TopicDraft): Promise<boolean> => {
    const patch = changedFields(topic, draft)
    if (patch === null) return false
    const accepted = await updateTopic(topic.id, patch)
    // Close and move focus only if the open panel is still this topic's.
    if (accepted && editingRef.current === topic.id) {
      showEditing(null)
      pendingFocus.current = `edit-${topic.id}`
    }
    return accepted
  }

  const handleReload = () => {
    if (editingId !== null) clearError(editKey(editingId))
    showEditing(null)
    void reload()
  }

  const handleHideOpen = (topic: AdminTopic) => {
    clearError(toggleKey(topic.id))
    clearNotice()
    showEditing(null)
    showHiding(topic.id)
    pendingFocus.current = 'confirm'
  }

  const handleHideConfirm = async (topic: AdminTopic) => {
    const accepted = await setHidden(topic.id, true)
    if (accepted && hidingRef.current === topic.id) {
      showHiding(null)
      pendingFocus.current = `toggle-${topic.id}`
    }
  }

  const handleHideCancel = (topicId: number) => {
    showHiding(null)
    clearError(toggleKey(topicId))
    pendingFocus.current = `toggle-${topicId}`
  }

  const handleHideKeyDown = (event: KeyboardEvent, topic: AdminTopic) => {
    if (event.key !== 'Escape' || pending[toggleKey(topic.id)] === true) return
    event.stopPropagation()
    handleHideCancel(topic.id)
  }

  const handleShow = (topic: AdminTopic) => {
    clearNotice()
    void setHidden(topic.id, false)
  }

  // A failure whose own panel is not open is shown beside its row instead.
  const rowErrors: Record<number, string[]> = {}
  for (const topic of topics) {
    const messages = [
      hidingId === topic.id ? undefined : errors[toggleKey(topic.id)]?.message,
      editingId === topic.id ? undefined : errors[editKey(topic.id)]?.message,
    ].filter((message): message is string => message !== undefined)
    if (messages.length > 0) rowErrors[topic.id] = messages
  }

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
          {/* Always mounted, so a change of text is announced; it takes no room when empty. */}
          <Box
            ref={noticeRef}
            tabIndex={-1}
            role="status"
            aria-live="polite"
            outline="none"
            mb={notice === null ? 0 : 8}
          >
            {notice === null ? null : <Text recipe="body">{notice}</Text>}
          </Box>
          <Stack gap={8}>
            {reloading ? <InlineLoading task="topics" /> : null}

            {listError !== null && topics.length > 0 ? (
              <ErrorState failedAction="reload the topics">
                <RetryAction
                  failedAction="reload the topics"
                  retrying={reloading}
                  onRetry={() => void reload()}
                />
              </ErrorState>
            ) : null}

            {topics.length === 0 ? (
              <EmptyState subject="topics" nextAction="Add the first topic below." />
            ) : null}

            {editing ? (
              <TopicForm
                key={editing.id}
                mode="edit"
                topic={editing}
                headingRef={editHeadingRef}
                isSaving={pending[editKey(editing.id)] === true}
                serverError={errors[editKey(editing.id)] ?? null}
                onSubmit={(draft) => handleEditSubmit(editing, draft)}
                onCancel={() => handleEditClose(editing.id)}
                onReload={handleReload}
              />
            ) : null}

            {hiding ? (
              <Box ref={confirmRef} onKeyDown={(event) => handleHideKeyDown(event, hiding)}>
                <DestructiveAction
                  action={`Hide ${hiding.name}`}
                  subject={`${hiding.name} has ${blogCount(hiding.post_count)}`}
                  consequence="It leaves the topic rows, the /blog filter and the sitemap, and new blogs are no longer given this topic. Its page and its blogs stay online. You can show it again at any time."
                  isReversible
                  isSubmitting={pending[toggleKey(hiding.id)] === true}
                  error={errors[toggleKey(hiding.id)]?.message}
                  onConfirm={() => void handleHideConfirm(hiding)}
                  onCancel={() => handleHideCancel(hiding.id)}
                />
              </Box>
            ) : null}

            {topics.length === 0 ? null : (
              <TopicTable
                topics={topics}
                pending={pending}
                rowErrors={rowErrors}
                onEdit={handleEditOpen}
                onHide={handleHideOpen}
                onShow={handleShow}
              />
            )}

            <TopicForm
              mode="create"
              isSaving={pending[CREATE_KEY] === true}
              serverError={errors[CREATE_KEY] ?? null}
              onSubmit={handleCreate}
            />
          </Stack>
        </Section>
      </Box>
    </ContentContainer>
  )
}

export default TopicAdminPage
