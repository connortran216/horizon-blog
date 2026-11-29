/**
 * The topic table. Every topic the server returned, hidden ones included, in
 * the server's order. Each row has two buttons, Edit and Hide or Show, named
 * after their topic; there is no delete. The buttons carry a `data-topic-action`
 * hook so the page can return focus to one after a panel closes.
 */

import { Stack, StatusBadge, Text, Button, DataTable } from '../../../design-system'
import type { DataTableColumn } from '../../../design-system'
import { componentTokens } from '../../../theme/tokens'
import { topicAddress } from '../topics-admin.logic'
import type { AdminTopic } from '../topics-admin.types'
import { toggleKey, type PendingMap } from '../useTopicAdmin'

export interface TopicTableProps {
  topics: readonly AdminTopic[]
  pending: PendingMap
  /** Failures that have no panel of their own open, shown beside their row. */
  rowErrors: Readonly<Record<number, readonly string[]>>
  onEdit: (topic: AdminTopic) => void
  onHide: (topic: AdminTopic) => void
  onShow: (topic: AdminTopic) => void
}

const TopicTable = ({ topics, pending, rowErrors, onEdit, onHide, onShow }: TopicTableProps) => {
  const columns: DataTableColumn<AdminTopic>[] = [
    {
      key: 'name',
      label: 'Topic',
      render: (topic) => (
        <Stack gap={1} minW="0">
          <Text recipe="body" as="span" fontWeight="semibold">
            {topic.name}
          </Text>
          <Text recipe="metadata" as="span">
            {topic.description}
          </Text>
        </Stack>
      ),
    },
    {
      key: 'slug',
      label: 'Address',
      render: (topic) => (
        <Text recipe="body" as="span">
          {topicAddress(topic.slug)}
        </Text>
      ),
    },
    {
      key: 'post_count',
      label: 'Blogs',
      isNumeric: true,
      render: (topic) => <span>{topic.post_count}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (topic) =>
        topic.hidden ? (
          <StatusBadge tone="warning">Hidden</StatusBadge>
        ) : (
          <StatusBadge tone="success">Visible</StatusBadge>
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (topic) => (
        <Stack gap={2}>
          <Stack direction="row" gap={2} collapseAt="sm" flexWrap="wrap">
            <Button
              tone="secondary"
              aria-label={`Edit ${topic.name}`}
              data-topic-action={`edit-${topic.id}`}
              onClick={() => onEdit(topic)}
            >
              Edit
            </Button>
            <Button
              tone="secondary"
              aria-label={`${topic.hidden ? 'Show' : 'Hide'} ${topic.name}`}
              data-topic-action={`toggle-${topic.id}`}
              isLoading={pending[toggleKey(topic.id)] === true}
              loadingLabel={`${topic.hidden ? 'Showing' : 'Hiding'} ${topic.name}`}
              onClick={() => (topic.hidden ? onShow(topic) : onHide(topic))}
            >
              {topic.hidden ? 'Show' : 'Hide'}
            </Button>
          </Stack>
          {(rowErrors[topic.id] ?? []).map((message) => (
            <Text
              key={message}
              recipe="metadata"
              role="alert"
              color={componentTokens.field.invalidText}
            >
              {message}
            </Text>
          ))}
        </Stack>
      ),
    },
  ]

  return (
    <DataTable
      caption="All topics"
      columns={columns}
      rows={topics}
      rowKey={(topic) => String(topic.id)}
    />
  )
}

export default TopicTable
