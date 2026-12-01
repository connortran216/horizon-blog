/**
 * One `renderPreview` for Crepe's single CodeMirror slot. Each renderer owns a
 * set of languages and returns `null` for the rest; the first that answers wins.
 */

type PreviewValue = null | string | HTMLElement

export type CodePreviewRenderer = (
  language: string,
  content: string,
  applyPreview: (value: PreviewValue) => void,
) => void | null

export const CODE_PREVIEW_LABEL = 'Preview'

export const codePreviewToggleText = (previewOnlyMode: boolean): string =>
  previewOnlyMode ? 'Show code' : 'Show preview'

export const createCodePreviewRenderer =
  (renderers: CodePreviewRenderer[]): CodePreviewRenderer =>
  (language, content, applyPreview) => {
    for (const renderer of renderers) {
      if (renderer(language, content, applyPreview) !== null) {
        return
      }
    }

    return null
  }
