/**
 * Inserting an embed into the writing surface, through ProseMirror nodes (the
 * same route as `insertMermaidBlock`) so the Markdown serializer writes the
 * fence or the link. No Markdown is built by hand here.
 */

import { editorViewCtx } from '@milkdown/core'
import type { Ctx } from '@milkdown/ctx'
import type { Node as ProseMirrorNode } from '@milkdown/prose/model'
import { TextSelection } from '@milkdown/prose/state'
import type { EditorView } from '@milkdown/prose/view'
import { EMBED_LANGUAGES, validateHttpUrl } from '../../core/utils/embed-blocks.mjs'

export type EmbedInsert =
  | { type: 'block'; language: 'youtube' | 'link-card'; text: string }
  | { type: 'link'; url: string }

const isEmbedLanguage = (language: string): boolean =>
  language === EMBED_LANGUAGES.video || language === EMBED_LANGUAGES.card

const buildNode = (view: EditorView, payload: EmbedInsert): ProseMirrorNode | null => {
  const { schema } = view.state

  if (payload.type === 'block') {
    const codeBlock = schema.nodes.code_block

    if (!codeBlock || !isEmbedLanguage(payload.language) || !payload.text.trim()) {
      return null
    }

    return codeBlock.create({ language: payload.language }, schema.text(payload.text))
  }

  const href = validateHttpUrl(payload.url)
  const paragraph = schema.nodes.paragraph
  const linkMark = schema.marks.link

  if (!href || !paragraph || !linkMark) {
    return null
  }

  return paragraph.create(null, schema.text(payload.url.trim(), [linkMark.create({ href })]))
}

export const insertEmbedIntoView = (view: EditorView, payload: EmbedInsert): boolean => {
  const node = buildNode(view, payload)

  if (!node) {
    return false
  }

  const { selection } = view.state
  const currentBlockIsEmpty =
    selection.empty &&
    selection.$from.parent.isTextblock &&
    selection.$from.parent.textContent.trim().length === 0

  let tr = view.state.tr

  if (currentBlockIsEmpty) {
    tr = tr.replaceWith(selection.$from.before(), selection.$from.after(), node)
  } else {
    tr = tr.replaceSelectionWith(node, false)
  }

  const endPos = Math.min(tr.selection.to, tr.doc.content.size)
  tr = tr.setSelection(TextSelection.near(tr.doc.resolve(endPos), 1)).scrollIntoView()
  view.dispatch(tr)
  view.focus()

  return true
}

export const insertEmbed = (ctx: Ctx, payload: EmbedInsert): boolean =>
  insertEmbedIntoView(ctx.get(editorViewCtx) as EditorView, payload)

export const EMBED_ICON = `
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="32"
    height="32"
    viewBox="0 0 24 24"
  >
    <path
      fill="currentColor"
      d="M10.59 13.41a1 1 0 0 1 0-1.41l3-3a1 1 0 1 1 1.41 1.41l-3 3a1 1 0 0 1-1.41 0ZM7.05 16.95a3.5 3.5 0 0 1 0-4.95l2.12-2.12 1.41 1.41L8.46 13.4a1.5 1.5 0 0 0 2.12 2.12l2.12-2.12 1.41 1.41-2.12 2.12a3.5 3.5 0 0 1-4.94.02Zm9.9-9.9a3.5 3.5 0 0 1 0 4.95l-2.12 2.12-1.41-1.41 2.12-2.12a1.5 1.5 0 0 0-2.12-2.12L11.3 8.6 9.88 7.18l2.12-2.12a3.5 3.5 0 0 1 4.95 0Z"
    />
  </svg>
`
