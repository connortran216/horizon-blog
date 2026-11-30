import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./crepe-theme.css', import.meta.url), 'utf8')

const ruleFor = (selectorPart: string): string => {
  const index = css.indexOf(selectorPart)
  expect(index, `${selectorPart} is in the stylesheet`).toBeGreaterThan(-1)

  return css.slice(index, css.indexOf('}', index))
}

describe('embed styles', () => {
  it('hides the tools row of an embed when read-only', () => {
    const rule = ruleFor('.milkdown-code-block:has(.horizon-embed) .tools {')

    expect(css).toContain("[data-readonly='true'] .milkdown-code-block:has(.horizon-embed) .tools")
    expect(rule).toContain('display: none')
  })

  it('hides an invalid embed block entirely when read-only', () => {
    expect(ruleFor(':has(.horizon-embed--invalid) {')).toContain('display: none')
  })

  it('keeps the player 16:9 at full width', () => {
    const rule = ruleFor('.horizon-embed--video iframe {')

    expect(rule).toContain('width: 100%')
    expect(rule).toContain('aspect-ratio: 16 / 9')
    expect(rule).toContain('border: 0')
  })

  it('stacks the card image above the text and constrains it', () => {
    expect(ruleFor('.horizon-link-card__image {')).toContain('max-height: 200px')
    expect(ruleFor('.horizon-link-card {')).toContain('flex-direction: column')
    expect(css).toContain('@media (min-width: 480px)')
  })
})
