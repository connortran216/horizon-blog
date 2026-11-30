// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import {
  CODE_PREVIEW_LABEL,
  codePreviewToggleText,
  createCodePreviewRenderer,
  type CodePreviewRenderer,
} from './codePreview'
import { createEmbedPreviewRenderer } from './embeds'

const owning =
  (language: string): CodePreviewRenderer =>
  (value, _content, applyPreview) => {
    if (value !== language) {
      return null
    }

    applyPreview(document.createElement('div'))
  }

describe('createCodePreviewRenderer', () => {
  it('routes mermaid to the mermaid renderer and embeds to the embed renderer', () => {
    const mermaid = vi.fn(owning('mermaid'))
    const embeds = vi.fn(createEmbedPreviewRenderer({ readOnly: false }))
    const render = createCodePreviewRenderer([mermaid, embeds])
    const applyPreview = vi.fn()

    render('mermaid', 'graph TD', applyPreview)

    expect(mermaid).toHaveBeenCalledTimes(1)
    expect(embeds).not.toHaveBeenCalled()

    render('link-card', '{}', applyPreview)

    expect(embeds).toHaveBeenCalledTimes(1)
    expect(applyPreview).toHaveBeenCalledTimes(2)
  })

  it('returns null for other languages', () => {
    const render = createCodePreviewRenderer([
      owning('mermaid'),
      createEmbedPreviewRenderer({ readOnly: true }),
    ])
    const applyPreview = vi.fn()

    expect(render('python', 'print(1)', applyPreview)).toBeNull()
    expect(applyPreview).not.toHaveBeenCalled()
  })

  it('uses the neutral preview label and toggle text', () => {
    expect(CODE_PREVIEW_LABEL).toBe('Preview')
    expect(codePreviewToggleText(true)).toBe('Show code')
    expect(codePreviewToggleText(false)).toBe('Show preview')
  })
})
