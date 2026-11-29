/**
 * The article's language is a rendered contract: only markup can prove `lang`
 * lands on the `article` element (and nowhere else) and that a post with no
 * language declares nothing.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import horizonTheme from '../../../theme/horizon'
import { ReaderFrame, type ReaderFrameProps } from './ReaderFrame'

function render(props: Partial<ReaderFrameProps> = {}): string {
  return renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <ReaderFrame identity={<h1>Title</h1>} {...props}>
        <p>Body</p>
      </ReaderFrame>
    </ChakraProvider>,
  )
}

describe('ReaderFrame language', () => {
  it('puts lang on the article element', () => {
    const markup = render({ lang: 'vi' })

    expect(markup).toMatch(/<article[^>]*\slang="vi"/)
    expect(markup.match(/lang="/g)).toHaveLength(1)
  })

  it('renders no lang attribute without one', () => {
    expect(render()).not.toContain('lang=')
    expect(render({ lang: undefined })).not.toContain('lang=')
  })
})
