// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { Schema } from '@milkdown/prose/model'
import { EditorState } from '@milkdown/prose/state'
import { EditorView } from '@milkdown/prose/view'
import { insertEmbedIntoView } from './embedInsert'

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'text*', toDOM: () => ['p', 0] },
    code_block: {
      group: 'block',
      content: 'text*',
      attrs: { language: { default: '' } },
      toDOM: () => ['pre', 0],
    },
    text: { group: 'inline' },
  },
  marks: { link: { attrs: { href: {} }, toDOM: (mark) => ['a', { href: mark.attrs.href }, 0] } },
})

const makeView = () =>
  new EditorView(document.createElement('div'), {
    state: EditorState.create({
      schema,
      doc: schema.node('doc', null, [schema.node('paragraph')]),
    }),
  })

describe('insertEmbedIntoView', () => {
  it('writes a youtube code block through the node API', () => {
    const view = makeView()
    const text = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

    expect(insertEmbedIntoView(view, { type: 'block', language: 'youtube', text })).toBe(true)

    const first = view.state.doc.firstChild
    expect(first?.type.name).toBe('code_block')
    expect(first?.attrs.language).toBe('youtube')
    expect(first?.textContent).toBe(text)
  })

  it('writes a plain link as a paragraph with a link mark', () => {
    const view = makeView()

    expect(insertEmbedIntoView(view, { type: 'link', url: 'https://example.com/a' })).toBe(true)

    const first = view.state.doc.firstChild
    expect(first?.type.name).toBe('paragraph')
    expect(first?.firstChild?.marks[0].attrs.href).toBe('https://example.com/a')
  })

  it('refuses a javascript: link and an unknown fence language', () => {
    const view = makeView()

    expect(insertEmbedIntoView(view, { type: 'link', url: 'javascript:alert(1)' })).toBe(false)
    expect(
      insertEmbedIntoView(view, {
        type: 'block',
        language: 'html' as 'youtube',
        text: '<script>',
      }),
    ).toBe(false)
    expect(view.state.doc.textContent).toBe('')
  })
})
