// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import theme from '../../../theme/horizon'
import { Comment } from '../comments.types'
import CommentActions from './CommentActions'

const baseComment: Comment = {
  id: 1,
  parentId: null,
  depth: 0,
  content: 'Content',
  author: { name: 'Reader' },
  createdAt: '2026-07-27T10:00:00Z',
  editedAt: null,
  isRemoved: false,
  replyCount: 0,
  canEdit: false,
  canRemove: false,
  canReply: false,
}

describe('CommentActions', () => {
  it('renders only capabilities supplied by the API', () => {
    const markup = renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <CommentActions
          comment={{ ...baseComment, canEdit: true, canRemove: true }}
          isLoading={false}
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onRemove={vi.fn()}
        />
      </ChakraProvider>,
    )

    expect(markup).toContain('Edit')
    expect(markup).toContain('Remove')
    expect(markup).not.toContain('>Reply<')
  })

  const openDialog = async (comment: Comment) => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () =>
      root.render(
        <ChakraProvider theme={theme}>
          <CommentActions
            comment={comment}
            isLoading={false}
            onReply={vi.fn()}
            onEdit={vi.fn()}
            onRemove={vi.fn()}
          />
        </ChakraProvider>,
      ),
    )
    const remove = [...container.querySelectorAll('button')].find((b) =>
      (b.getAttribute('aria-label') ?? b.textContent ?? '').startsWith('Remove'),
    )!
    const name = remove.getAttribute('aria-label')
    await act(async () => remove.click())
    const dialog = document.body.querySelector('[role="alertdialog"]')?.textContent ?? ''
    act(() => root.unmount())
    container.remove()

    return { dialog, name }
  }

  it("shows the moderation copy for a reader's comment", async () => {
    const { dialog } = await openDialog({
      ...baseComment,
      canRemove: true,
      author: { name: 'Lan' },
    })

    expect(dialog).toContain("Remove this reader's comment?")
    expect(dialog).toContain('You can remove comments on this post')
    expect(dialog).toContain("Lan's comment will be hidden for everyone")
    expect(dialog).toContain('Remove comment')
  })

  it('keeps the existing copy for an own comment', async () => {
    const { dialog } = await openDialog({ ...baseComment, canRemove: true, canEdit: true })

    expect(dialog).toContain('Remove this comment?')
    expect(dialog).toContain(
      'Its text will no longer be visible. Replies remain in context when needed.',
    )
    expect(dialog).not.toContain('author of this post')
  })

  it('names the Remove button with the reader', async () => {
    const moderation = await openDialog({
      ...baseComment,
      canRemove: true,
      author: { name: 'Lan' },
    })
    const own = await openDialog({ ...baseComment, canRemove: true, canEdit: true })

    expect(moderation.name).toBe("Remove Lan's comment")
    expect(own.name).toBe('Remove')
  })
})
