import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Everything the import feature shows came from another site, or from the server's reading of it. */
const UNSAFE =
  /dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write|srcDoc/

const walk = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry)

    return statSync(path).isDirectory() ? walk(path) : [path]
  })

describe('imported content is never turned into markup', () => {
  it('the pattern recognises each way of doing it', () => {
    for (const sample of [
      '<div dangerouslySetInnerHTML={{ __html: x }} />',
      'node.innerHTML = x',
      'node.outerHTML = x',
      "node.insertAdjacentHTML('beforeend', x)",
      'document.write(x)',
      '<iframe srcDoc={x} />',
    ]) {
      expect(UNSAFE.test(sample), sample).toBe(true)
    }
  })

  it('src/features/import never uses innerHTML or dangerouslySetInnerHTML', () => {
    const sources = walk('src/features/import').filter(
      (file) => /\.(ts|tsx)$/.test(file) && !/\.test\.(ts|tsx)$/.test(file),
    )

    expect(sources.length).toBeGreaterThan(5)
    expect(sources.filter((file) => UNSAFE.test(readFileSync(file, 'utf8')))).toEqual([])
  })
})
