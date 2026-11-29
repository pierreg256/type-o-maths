import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..')

describe('brand', () => {
  it('uses the app icon (design/app-icon.svg) as the website mark', () => {
    expect(readFileSync(join(root, 'site/assets/mark.svg'), 'utf8')).toBe(
      readFileSync(join(root, 'design/app-icon.svg'), 'utf8')
    )
  })
})
