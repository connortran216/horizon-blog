/**
 * The author block is a rendered slot: its place between the feedback and the conversation is
 * markup order, which only a render can prove.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import horizonTheme from '../../../theme/horizon'
import { ReaderFrame, type ReaderFrameProps } from './ReaderFrame'

const render = (props: Partial<ReaderFrameProps> = {}): string =>
  renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <ReaderFrame
        title={<span>Title</span>}
        metadata={<p>Metadata</p>}
        feedback={<div>Feedback region</div>}
        discussion={<div>Discussion region</div>}
        related={<div>Related region</div>}
        {...props}
      >
        <p>Prose region</p>
      </ReaderFrame>
    </ChakraProvider>,
  )

describe('ReaderFrame slots', () => {
  it('renders the author block between feedback and discussion', () => {
    const markup = render({ authorBlock: <section>Author block region</section> })
    const positions = [
      'Prose region',
      'Feedback region',
      'Author block region',
      'Discussion region',
      'Related region',
    ].map((needle) => markup.indexOf(needle))

    expect(positions.every((position) => position > -1)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  it('renders nothing for an empty author block', () => {
    const markup = render()

    expect(markup).not.toContain('Author block region')
    expect(markup.indexOf('Feedback region')).toBeLessThan(markup.indexOf('Discussion region'))
  })
})
