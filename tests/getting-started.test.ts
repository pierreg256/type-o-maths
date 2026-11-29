import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import { renderDocument } from '@render/markdown'
import { referencedImages } from '../src/main/images'

const ROOT = join(__dirname, '..', 'resources', 'getting-started')

function exercises(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    if (statSync(path).isDirectory()) return name === 'images' ? [] : exercises(path)
    return name.endsWith('.md') ? [path] : []
  })
}

describe('Getting started library', () => {
  const files = exercises(ROOT)
  const layers = [{ source: 'typeomaths.yaml', text: readFileSync(join(ROOT, 'typeomaths.yaml'), 'utf8') }]

  it('has its chapters and exercises', () => {
    // Compare with / on every system (Windows paths use \\).
    expect(files.map((f) => relative(ROOT, f).split('\\').join('/')).sort()).toEqual(
      [
        '1 - First steps/Settings and PDF.md',
        '1 - First steps/Write and see.md',
        '2 - Maths/Equations.md',
        '2 - Maths/Help while typing.md',
        '2 - Maths/Physics notation.md',
        '3 - Figures/Graphs.md',
        '3 - Figures/Images.md',
        '4 - Sample exercises/Free fall.md',
        '4 - Sample exercises/RC circuit.md',
        'Start here.md'
      ].sort()
    )
  })

  for (const file of exercises(ROOT)) {
    it(`renders ${relative(ROOT, file)} without any error`, () => {
      const source = readFileSync(file, 'utf8')
      const result = renderDocument(source, layers, { documentPath: file })
      expect(result.mathErrors).toBe(0)
      expect(result.refErrors).toBe(0)
      expect(result.configErrors).toEqual([])
      expect(result.meta.fields.title).toBeTruthy()
      for (const image of referencedImages(source)) {
        expect(existsSync(join(file, '..', 'images', image)), image).toBe(true)
      }
    })
  }
})
