/**
 * CrepeEditor - the writing surface.
 *
 * A WYSIWYG markdown editor built on Crepe (@milkdown/crepe). Rich-text
 * editing, wiki-link and hashtag conversion, mermaid previews and CodeMirror
 * code blocks all belong to Crepe and are untouched by the v2 migration.
 *
 * What the migration changed is the frame: this component no longer draws a
 * border, a radius, a shadow or a backdrop of its own. One visual owner per
 * surface - inside the editor that owner is `WorkspaceShell`, and inside the
 * reader it is `Prose`. Drawing a second card here put a bordered panel inside
 * a bordered panel and gave the read-only article a 500px-tall glass box it had
 * no use for.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Crepe, CrepeFeature } from '@milkdown/crepe'
import { editorViewCtx, parserCtx } from '@milkdown/core'
import type { BlockEditFeatureConfig } from '@milkdown/crepe/feature/block-edit'
import type { EditorView } from '@milkdown/prose/view'
import type { Node as ProseMirrorNode } from '@milkdown/prose/model'
import { Box, useColorMode, useToast } from '@chakra-ui/react'
import { space } from '../../theme/tokens'
import { CREPE_CONFIG } from '../../config/crepe.config'
import { crepeFeatures, crepeSurface, readingCodeMirrorExtensions } from './crepe.features'
import { useCrepeCodeScrollFade } from './crepe.presentation'
import { horizonSyntaxExtensions } from './crepe.syntax'
import { parseWikiLinks } from './plugins/wikiLinkPlugin'
import { parseHashtags } from './plugins/hashtagPlugin'
import { createMermaidFeatureConfigs, createMermaidPreviewRenderer } from './mermaid'
import {
  CODE_PREVIEW_LABEL,
  codePreviewToggleText,
  createCodePreviewRenderer,
  type CodePreviewRenderer,
} from './codePreview'
import { createEmbedPreviewRenderer } from './embeds'
import { EMBED_ICON, insertEmbed, type EmbedInsert } from './embedInsert'
import MermaidZoomModal from './MermaidZoomModal'
import {
  deletePostMedia,
  getPostMedia,
  mapMediaApiError,
  resolveMediaUrls,
  uploadPostMedia,
} from '../../features/media/media.api'
import {
  normalizeMarkdownToMediaTokens,
  parseMediaIdsFromMarkdown,
  replaceMediaTokensWithUrls,
} from '../../features/media/media.tokens'
import { validatePostMediaFile } from '../../features/media/media.upload'
import { buildUniqueHeadingId, slugifyHeadingText } from '../../core/utils/heading.utils'
import '@milkdown/crepe/theme/common/style.css'
import './crepe-theme.css'

const headingSelector = 'h1, h2, h3, h4, h5, h6'

/**
 * The blank writing area's minimum height, derived from the spacing scale.
 *
 * The token source has no editor-canvas height - the tallest thing on it is
 * `space[24]` (96px), which is a gap between blocks rather than the size of a
 * page of writing. Multiplying the largest step is how this stays traceable to
 * the scale instead of becoming another bare pixel value; the missing token is
 * reported rather than invented here.
 */
const editorCanvasMinHeight = `calc(${space[24]} * 5)`

const decodeHash = (hash: string): string => {
  try {
    return decodeURIComponent(hash)
  } catch {
    return hash
  }
}

const findHashTarget = (root: HTMLElement, hash: string): HTMLElement | null => {
  const targetId = decodeHash(hash.slice(1))

  if (!targetId) {
    return null
  }

  const byId = root.querySelector<HTMLElement>(`#${CSS.escape(targetId)}`)
  if (byId) {
    return byId
  }

  const byName = root.querySelector<HTMLElement>(`[name="${CSS.escape(targetId)}"]`)
  if (byName) {
    return byName
  }

  const normalizedTargetId = slugifyHeadingText(targetId)
  if (!normalizedTargetId || normalizedTargetId === targetId) {
    return null
  }

  return root.querySelector<HTMLElement>(`#${CSS.escape(normalizedTargetId)}`)
}

const normalizeReaderPath = (path: string): string => {
  const decodedPath = decodeHash(path)
  return decodedPath.length > 1 ? decodedPath.replace(/\/+$/g, '') : decodedPath
}

const getReaderHash = (anchor: HTMLAnchorElement): string | null => {
  if (!anchor.hash) {
    return null
  }

  const url = new URL(anchor.href, window.location.href)
  const currentPath = normalizeReaderPath(window.location.pathname)
  const linkPath = normalizeReaderPath(url.pathname)
  const pointsToCurrentDocument =
    linkPath === currentPath || linkPath === '/' || linkPath === '/blog'

  if (url.origin !== window.location.origin || !pointsToCurrentDocument) {
    return null
  }

  return url.hash
}

const scrollToReaderHashTarget = (root: HTMLElement, anchor: HTMLAnchorElement): boolean => {
  const hash = getReaderHash(anchor)
  if (!hash) {
    return false
  }

  const targetElement = findHashTarget(root, hash)
  if (!targetElement) {
    return false
  }

  targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' })
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}${hash}`,
  )

  return true
}

interface CrepeEditorProps {
  initialContent?: string
  onChange?: (markdown: string) => void
  readOnly?: boolean
  placeholder?: string
  inputId?: string
  inputName?: string
  postId?: number | null
  ensurePostId?: () => Promise<number | null>
  /**
   * Writing surface only: adds the "Embed a link" slash-menu item. The host
   * opens its dialog and calls `insert` with the block or link to place.
   */
  onRequestEmbed?: (insert: (payload: EmbedInsert) => boolean) => void
}

/**
 * CrepeEditor - WYSIWYG markdown editor component
 */
export const CrepeEditor: React.FC<CrepeEditorProps> = ({
  initialContent = '',
  onChange,
  readOnly = false,
  placeholder,
  inputId = 'blog-content',
  inputName = 'blogContent',
  postId = null,
  ensurePostId,
  onRequestEmbed,
}) => {
  const editorRef = useRef<HTMLDivElement>(null)
  const crepeRef = useRef<Crepe | null>(null)
  const lastContentRef = useRef<string>(initialContent)
  const isEditorReadyRef = useRef<boolean>(false)
  const isMountedRef = useRef<boolean>(true)
  const urlToMediaIdRef = useRef<Record<string, string>>({})
  const managedMediaIdsRef = useRef<Set<string>>(new Set())
  const previousTokenIdsRef = useRef<Set<string>>(new Set())
  const pendingExternalContentRef = useRef<string | null>(null)
  const postIdRef = useRef<number | null>(postId)
  const ensurePostIdRef = useRef<typeof ensurePostId>(ensurePostId)
  const onRequestEmbedRef = useRef<typeof onRequestEmbed>(onRequestEmbed)
  const [mermaidZoomSvg, setMermaidZoomSvg] = useState<string | null>(null)
  const { colorMode } = useColorMode()
  const toast = useToast()
  const mermaidTheme = colorMode === 'dark' ? 'dark' : 'neutral'
  // The menu item exists only when a host can answer it; the handler itself is read from a ref.
  const canEmbed = Boolean(onRequestEmbed)

  // Keeps every fenced block's `.cm-scroller` edge fade current - see
  // `useCrepeCodeScrollFade` for why this cannot be `Prose`'s own sweep.
  useCrepeCodeScrollFade(editorRef)

  const applyHeadingAnchors = useCallback(() => {
    if (!readOnly || !editorRef.current) {
      return
    }

    const slugCounts = new Map<string, number>()
    const headings = editorRef.current.querySelectorAll<HTMLHeadingElement>(headingSelector)

    headings.forEach((heading) => {
      const id = buildUniqueHeadingId(heading.textContent || '', slugCounts)
      if (!id) {
        return
      }

      heading.id = id
    })
  }, [readOnly])

  useEffect(() => {
    postIdRef.current = postId
    onRequestEmbedRef.current = onRequestEmbed
    ensurePostIdRef.current = ensurePostId
  }, [postId, ensurePostId])

  const syncExternalContent = useCallback(
    async (sourceMarkdown: string, retries: number = 8): Promise<void> => {
      if (!crepeRef.current) return

      const normalizedMarkdown = normalizeMarkdownToMediaTokens(
        sourceMarkdown,
        urlToMediaIdRef.current,
      )
      if (onChange && normalizedMarkdown !== sourceMarkdown) {
        onChange(normalizedMarkdown)
      }
      const tokenIds = parseMediaIdsFromMarkdown(normalizedMarkdown)
      let nextContent = normalizedMarkdown

      if (tokenIds.length > 0) {
        const mediaMap = await resolveMediaUrls(tokenIds)
        nextContent = replaceMediaTokensWithUrls(normalizedMarkdown, mediaMap)
        Object.entries(mediaMap).forEach(([mediaId, value]) => {
          urlToMediaIdRef.current[value.url] = mediaId
          managedMediaIdsRef.current.add(mediaId)
        })
      }

      const convertedContent = parseWikiLinks(parseHashtags(nextContent))

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        if (!isMountedRef.current || !crepeRef.current) return
        try {
          crepeRef.current.editor.action((ctx) => {
            const view = ctx.get(editorViewCtx) as EditorView
            const parser = ctx.get(parserCtx) as (text: string) => ProseMirrorNode
            const doc = parser(convertedContent)
            const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content)
            view.dispatch(tr)
          })

          previousTokenIdsRef.current = new Set(parseMediaIdsFromMarkdown(normalizedMarkdown))
          lastContentRef.current = normalizedMarkdown
          return
        } catch (error) {
          const maybeMilkdownError = error as { code?: string }
          const canRetry = maybeMilkdownError?.code === 'contextNotFound' && attempt < retries
          if (!canRetry) throw error
          await new Promise((resolve) => {
            setTimeout(resolve, 50)
          })
        }
      }
    },
    [],
  )

  const handleMermaidPreviewClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target

    if (!(target instanceof HTMLElement)) {
      return
    }

    const zoomButton = target.closest<HTMLButtonElement>('[data-mermaid-zoom-trigger="true"]')

    if (!zoomButton || !editorRef.current?.contains(zoomButton)) {
      return
    }

    event.preventDefault()
    event.stopPropagation()

    const preview = zoomButton.closest<HTMLElement>('.mermaid-preview')
    const diagramSvg = preview?.querySelector<SVGSVGElement>('.mermaid-preview__diagram svg')

    if (diagramSvg) {
      setMermaidZoomSvg(diagramSvg.outerHTML)
    }
  }, [])

  const handleEditorClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      handleMermaidPreviewClick(event)

      if (event.defaultPrevented || !readOnly || !editorRef.current) {
        return
      }

      const target = event.target
      if (!(target instanceof HTMLElement)) {
        return
      }

      const anchor = target.closest<HTMLAnchorElement>('a[href]')
      if (!anchor || !editorRef.current.contains(anchor)) {
        return
      }

      if (!scrollToReaderHashTarget(editorRef.current, anchor)) {
        return
      }

      event.preventDefault()
    },
    [handleMermaidPreviewClick, readOnly],
  )

  useEffect(() => {
    const root = editorRef.current
    if (!readOnly || !root) {
      return
    }

    const handleHashLinkClick = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) {
        return
      }

      const anchor = target.closest<HTMLAnchorElement>('a[href]')
      if (!anchor || !root.contains(anchor)) {
        return
      }

      applyHeadingAnchors()
      if (!scrollToReaderHashTarget(root, anchor)) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
    }

    root.addEventListener('click', handleHashLinkClick, true)
    return () => {
      root.removeEventListener('click', handleHashLinkClick, true)
    }
  }, [applyHeadingAnchors, readOnly])

  useEffect(() => {
    isMountedRef.current = true
    if (!editorRef.current) return
    let observer: MutationObserver | null = null
    let cancelled = false

    const initialize = async () => {
      if (postIdRef.current) {
        try {
          const postMedia = await getPostMedia(postIdRef.current)
          postMedia.forEach((item) => {
            managedMediaIdsRef.current.add(item.mediaId)
            if (item.url) {
              urlToMediaIdRef.current[item.url] = item.mediaId
            }
          })
        } catch (error) {
          console.error('Failed to load post media list:', error)
        }
      }

      if (cancelled) return

      const sourceInitialContent = lastContentRef.current
      const normalizedInitialContent = normalizeMarkdownToMediaTokens(
        sourceInitialContent,
        urlToMediaIdRef.current,
      )
      if (onChange && normalizedInitialContent !== sourceInitialContent) {
        onChange(normalizedInitialContent)
      }
      const tokenIds = parseMediaIdsFromMarkdown(normalizedInitialContent)
      let resolvedInitialContent = normalizedInitialContent

      if (tokenIds.length > 0) {
        try {
          const mediaMap = await resolveMediaUrls(tokenIds)
          resolvedInitialContent = replaceMediaTokensWithUrls(normalizedInitialContent, mediaMap)
          Object.entries(mediaMap).forEach(([mediaId, value]) => {
            urlToMediaIdRef.current[value.url] = mediaId
            managedMediaIdsRef.current.add(mediaId)
          })
        } catch (error) {
          console.error('Failed to resolve media URLs for editor:', error)
        }
      }

      if (cancelled) return

      // Convert custom syntax (wiki links, hashtags) to standard markdown
      const convertedContent = parseWikiLinks(parseHashtags(resolvedInitialContent))

      // A reading surface and a writing surface are two different builds, not
      // one build with a flag flipped afterwards. See `crepe.features.ts`.
      const features = crepeFeatures(crepeSurface(readOnly))

      /*
       * One preview slot for every language: Mermaid, then the embed blocks.
       * Each renderer answers only its own languages and returns null otherwise.
       */
      const mermaidRenderer = createMermaidPreviewRenderer({
        previewLoadingText: CREPE_CONFIG.mermaid.previewLoadingText,
        readOnly,
        theme: mermaidTheme,
      })
      const renderPreview: CodePreviewRenderer = createCodePreviewRenderer([
        ...(CREPE_CONFIG.features.mermaid ? [mermaidRenderer] : []),
        createEmbedPreviewRenderer({ readOnly }),
      ])

      const mermaidConfigs: Partial<ReturnType<typeof createMermaidFeatureConfigs>> = CREPE_CONFIG
        .features.mermaid
        ? createMermaidFeatureConfigs({
            defaultTemplate: CREPE_CONFIG.mermaid.defaultTemplate,
            previewLoadingText: CREPE_CONFIG.mermaid.previewLoadingText,
            readOnly,
            renderPreview,
            theme: mermaidTheme,
          })
        : {}

      // BlockEdit exists on the writing surface only, so the embed entry rides
      // on the same menu builder Mermaid uses.
      const mermaidBlockEdit = mermaidConfigs[CrepeFeature.BlockEdit]
      const blockEditConfig: BlockEditFeatureConfig | undefined =
        readOnly || !canEmbed
          ? mermaidBlockEdit
          : {
              ...(mermaidBlockEdit || {}),
              buildMenu: (builder) => {
                mermaidBlockEdit?.buildMenu?.(builder)

                builder.getGroup('advanced').addItem('embed-link', {
                  label: 'Embed a link',
                  icon: EMBED_ICON,
                  onRun: (ctx) => {
                    onRequestEmbedRef.current?.((payload) => insertEmbed(ctx, payload))
                  },
                })
              },
            }

      /*
       * One CodeMirror config, merged rather than spread twice: the mermaid
       * preview owns the same feature key, so two separate spreads would leave
       * whichever came last silently deleting the other's fields.
       *
       * ProseMirror's editable flag stops at the code block's boundary - each
       * fenced block is its own CodeMirror editor - so a reading surface has to
       * hand it the facets that own `contenteditable` itself.
       */
      const codeMirrorConfig = {
        renderPreview,
        previewLabel: CODE_PREVIEW_LABEL,
        previewOnlyByDefault: readOnly,
        previewToggleText: codePreviewToggleText,
        ...(mermaidConfigs[CrepeFeature.CodeMirror] || {}),
        /*
         * See `horizon-blog-s6q`. Two independent bugs kept every span in
         * One Dark, then in CodeMirror's own generic palette; both are now
         * fixed and verified in-browser (every `code.syntax.*` colour reads
         * >= 4.5:1 on `bg.code`, light and dark).
         *
         * Bug 1 - One Dark always won. `Crepe`'s constructor calls
         * `defaultsDeep(featureConfigs, defaultConfig)` (lodash), and
         * `defaultConfig[CrepeFeature.CodeMirror].theme` is `oneDark`. This
         * feature's config used to never set `theme` at all - only
         * `extensions` - so `defaultsDeep` saw the key entirely missing on
         * our side and copied `oneDark` onto `finalConfig.theme` untouched;
         * Crepe's own `feature/code-mirror` then unconditionally pushes
         * `theme` onto the extension list. Fix: hand our extension over AS
         * `theme` instead, so `defaultsDeep` has nothing left to fill in.
         *
         * Bug 2 - even with One Dark gone, no span got one of our eight
         * classes; it fell through to CodeMirror's own `defaultHighlightStyle`
         * (a fixed, non-theme-aware palette that failed the floor in both
         * modes). Root cause: this project's own `package.json` entry for
         * `@codemirror/language` (`^6.12.1`) resolved independently to
         * `6.12.4`, while every other consumer in the tree - `@milkdown/
         * crepe`, every `@codemirror/lang-*` package, the `codemirror` meta-
         * package, `@codemirror/theme-one-dark` - resolved the same range to
         * `6.12.1` (`@codemirror/state`, `@codemirror/view` and `@lezer/
         * highlight` were all singly-resolved; only `@codemirror/language`
         * was split). Each copy owns its own private, unexported
         * `highlighterFacet` (`Facet.define()` at module scope) - two
         * different objects. `horizonHighlightStyle` registered against the
         * 6.12.4 copy's facet, but the code block's actual rendering ran on
         * `basicSetup`/`@codemirror/lang-javascript`, bound to the 6.12.1
         * copy, whose `treeHighlighter` queried a `highlighterFacet` our
         * style was never added to. Fixed by pinning this project's
         * `@codemirror/language` dependency to the exact version the rest of
         * the tree already used (`package.json`/`yarn.lock`, outside
         * `src/components/editor/`) so only one copy - and one
         * `highlighterFacet` - exists.
         */
        theme: horizonSyntaxExtensions(),
        extensions: readOnly ? readingCodeMirrorExtensions() : [],
      }

      const crepe = new Crepe({
        root: editorRef.current as HTMLElement,
        defaultValue: convertedContent,
        features,
        featureConfigs: {
          // Placeholder configuration
          [CrepeFeature.Placeholder]: {
            text: placeholder || CREPE_CONFIG.behavior.placeholder,
          },
          ...mermaidConfigs,
          ...(blockEditConfig && !readOnly ? { [CrepeFeature.BlockEdit]: blockEditConfig } : {}),
          [CrepeFeature.CodeMirror]: codeMirrorConfig,
          ...(CREPE_CONFIG.features.imageBlock
            ? {
                [CrepeFeature.ImageBlock]: {
                  onUpload: async (file: File) => {
                    try {
                      const refusal = validatePostMediaFile(file)
                      if (refusal) throw new Error(refusal)

                      let targetPostId = postIdRef.current
                      if (!targetPostId && ensurePostIdRef.current) {
                        targetPostId = await ensurePostIdRef.current()
                      }

                      if (!targetPostId) {
                        throw new Error('Save draft first before uploading images')
                      }

                      const uploadResult = await uploadPostMedia(targetPostId, file)
                      if (!uploadResult.url) {
                        throw new Error('Upload succeeded but no preview URL is available')
                      }

                      urlToMediaIdRef.current[uploadResult.url] = uploadResult.mediaId
                      managedMediaIdsRef.current.add(uploadResult.mediaId)
                      return uploadResult.url
                    } catch (error) {
                      toast({
                        title: 'Upload failed',
                        description: mapMediaApiError(error, 'Failed to upload image'),
                        status: 'error',
                        duration: 4000,
                        isClosable: true,
                      })
                      throw error
                    }
                  },
                },
              }
            : {}),
        },
      })

      // Before `create()`, not after. Crepe's `editable` option reads this flag
      // live, so setting it here means the first render is already non-editable
      // and every node view is constructed for reading. Setting it afterwards
      // leaves a document full of node views that were built to be edited.
      if (readOnly) {
        crepe.setReadonly(true)
      }

      // Set up change listener using Crepe's on method before creating
      if (onChange) {
        crepe.on((listenerAPI) => {
          listenerAPI.markdownUpdated((_, markdown) => {
            // Only process changes when editor is fully ready
            if (!isEditorReadyRef.current) {
              return
            }

            const normalizedMarkdown = normalizeMarkdownToMediaTokens(
              markdown,
              urlToMediaIdRef.current,
            )

            const currentTokenIds = new Set(parseMediaIdsFromMarkdown(normalizedMarkdown))
            const removedTokenIds = Array.from(previousTokenIdsRef.current).filter(
              (id) => !currentTokenIds.has(id) && managedMediaIdsRef.current.has(id),
            )

            if (postIdRef.current && removedTokenIds.length > 0) {
              removedTokenIds.forEach((mediaId) => {
                deletePostMedia(postIdRef.current as number, mediaId)
                  .then(() => {
                    managedMediaIdsRef.current.delete(mediaId)
                    Object.keys(urlToMediaIdRef.current).forEach((url) => {
                      if (urlToMediaIdRef.current[url] === mediaId) {
                        delete urlToMediaIdRef.current[url]
                      }
                    })
                  })
                  .catch((error) => {
                    toast({
                      title: 'Delete image failed',
                      description: mapMediaApiError(
                        error,
                        'Failed to remove image from post media',
                      ),
                      status: 'error',
                      duration: 4000,
                      isClosable: true,
                    })
                  })
              })
            }

            previousTokenIdsRef.current = currentTokenIds
            // Mark this as the latest editor-authored content to avoid
            // re-syncing the same markdown back into the editor instance.
            lastContentRef.current = normalizedMarkdown
            onChange(normalizedMarkdown)
          })
        })
      }

      // Create editor and apply readonly mode
      crepe.create().then(() => {
        if (cancelled) {
          crepe.destroy()
          return
        }

        try {
          // Defer readiness until editor contexts are fully injected.
          setTimeout(() => {
            if (!isMountedRef.current || cancelled) return
            isEditorReadyRef.current = true
            previousTokenIdsRef.current = new Set(
              parseMediaIdsFromMarkdown(normalizedInitialContent),
            )
            const pendingContent = pendingExternalContentRef.current
            if (pendingContent && pendingContent !== lastContentRef.current) {
              void syncExternalContent(pendingContent).catch((error) => {
                console.error('Failed to sync pending editor content:', error)
              })
              pendingExternalContentRef.current = null
            }
          }, 0)

          const applyFormAttrs = () => {
            const editorInput = editorRef.current?.querySelector('[role="textbox"]')
            if (editorInput) {
              editorInput.setAttribute('id', inputId)
              editorInput.setAttribute('name', inputName)
            }

            const slashMenuInput = editorRef.current?.querySelector('input.input-area')
            if (slashMenuInput) {
              slashMenuInput.setAttribute('id', `${inputId}-command`)
              slashMenuInput.setAttribute('name', `${inputName}Command`)
            }

            applyHeadingAnchors()
          }

          applyFormAttrs()
          observer = new MutationObserver(applyFormAttrs)
          observer.observe(document.body, {
            childList: true,
            subtree: true,
          })
        } catch (error) {
          console.error('Error setting up editor:', error)
        }
      })

      crepeRef.current = crepe
    }

    initialize()

    // Note: Editor creation and setup already handled above in create().then()

    // Cleanup on unmount
    return () => {
      cancelled = true
      isMountedRef.current = false
      isEditorReadyRef.current = false
      observer?.disconnect()
      if (crepeRef.current) {
        crepeRef.current.destroy()
        crepeRef.current = null
      }
    }
    // `readOnly` is a dependency, not a runtime toggle: the two surfaces are
    // built from different feature sets and their node views read the editable
    // flag once, in their constructors, so switching surfaces means building a
    // new editor rather than flipping a flag on the old one.
  }, [applyHeadingAnchors, canEmbed, mermaidTheme, readOnly])

  // Update content when initialContent changes (e.g., edit existing post after async load)
  useEffect(() => {
    if (!isEditorReadyRef.current || !crepeRef.current) {
      pendingExternalContentRef.current = initialContent
      return
    }
    if (initialContent === lastContentRef.current) return
    void syncExternalContent(initialContent).catch((error) => {
      console.error('Failed to sync external editor content:', error)
    })
  }, [initialContent, syncExternalContent])

  return (
    <>
      <Box
        ref={editorRef}
        /*
         * No border, radius, shadow or background: `WorkspaceShell` owns the
         * panel in the editor and `Prose` owns the frame in the reader. The
         * focus ring is the global `*:focus-visible` rule on the ProseMirror
         * surface itself, which is the thing that actually receives focus.
         */
        overflow="visible"
        // A writing surface needs a target big enough to click into before a
        // word is typed. There is no editor-canvas height token, so this is
        // derived from the spacing scale rather than written as a bare pixel
        // value. Read-only use (the reader) sizes itself to its content.
        minH={readOnly ? undefined : editorCanvasMinHeight}
        className="crepe-editor-wrapper"
        data-readonly={readOnly ? 'true' : 'false'}
        onClick={handleEditorClick}
        sx={{
          '& .milkdown': {
            minHeight: readOnly ? undefined : editorCanvasMinHeight,
            overflow: 'visible',
          },
          '& .milkdown .ProseMirror': {
            overflow: 'visible',
          },
        }}
      />
      <MermaidZoomModal
        isOpen={Boolean(mermaidZoomSvg)}
        onClose={() => setMermaidZoomSvg(null)}
        svg={mermaidZoomSvg}
      />
    </>
  )
}

export default CrepeEditor
