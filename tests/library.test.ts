import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createChapter,
  createExercise,
  isInside,
  moveEntry,
  nameProblem,
  readTree,
  renameEntry,
  searchLibrary
} from '../src/main/library'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tom-lib-'))
  mkdirSync(join(root, 'Mechanics'))
  mkdirSync(join(root, 'Optics'))
  mkdirSync(join(root, 'Mechanics', 'images'))
  mkdirSync(join(root, '.git'))
  writeFileSync(join(root, 'Mechanics', 'Ex 10.md'), '---\ntitle: Pendulum\n---\nSmall oscillations of a pendule.')
  writeFileSync(join(root, 'Mechanics', 'Ex 2.md'), '---\ntitle: Chute libre\n---\nA ball falls.')
  writeFileSync(join(root, 'Mechanics', 'notes.txt'), 'not an exercise')
  writeFileSync(join(root, 'Optics', 'Lenses.md'), 'Thin lens: $\\frac{1}{f}$, accommodation.')
  writeFileSync(join(root, 'Intro.md'), 'Welcome')
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('readTree', () => {
  it('lists chapters then exercises, in natural order, hiding other files and folders', async () => {
    const tree = await readTree(root)
    expect(tree.children!.map((n) => `${n.kind}:${n.name}`)).toEqual(['folder:Mechanics', 'folder:Optics', 'file:Intro'])
    expect(tree.children![0].children!.map((n) => n.name)).toEqual(['Ex 2', 'Ex 10'])
  })
})

describe('isInside', () => {
  it('accepts the root and its descendants only', () => {
    expect(isInside(root, root)).toBe(true)
    expect(isInside(root, join(root, 'Optics', 'Lenses.md'))).toBe(true)
    expect(isInside(root, join(root, '..', 'elsewhere.md'))).toBe(false)
    expect(isInside(root, join(root + '-evil', 'x.md'))).toBe(false)
  })
})

describe('names', () => {
  it('explains invalid names', () => {
    expect(nameProblem('  ')).toBe('Type a name.')
    expect(nameProblem('a/b')).toContain('cannot contain')
    expect(nameProblem('.hidden')).toContain('dot')
    expect(nameProblem('Exercice 3 — été')).toBeNull()
  })
})

describe('file operations', () => {
  it('creates an exercise from the template, and refuses duplicates', async () => {
    const path = await createExercise(join(root, 'Optics'), 'Mirrors', new Date(2026, 10, 29))
    expect(path).toBe(join(root, 'Optics', 'Mirrors.md'))
    expect(readFileSync(path, 'utf8')).toBe('---\ntitle: Mirrors\ndate: 2026-11-29\n---\n\n## Exercise 1\n\n')
    await expect(createExercise(join(root, 'Optics'), 'Mirrors.md')).rejects.toThrow('"Mirrors" already exists here.')
  })

  it('quotes titles that YAML would misread', async () => {
    const path = await createExercise(root, 'TD 4 #2 forces', new Date(2026, 0, 1))
    expect(readFileSync(path, 'utf8')).toContain('title: "TD 4 #2 forces"')
  })

  it('creates chapters', async () => {
    const path = await createChapter(root, 'Thermodynamics')
    expect(existsSync(path)).toBe(true)
    await expect(createChapter(root, 'Optics')).rejects.toThrow('already exists')
  })

  it('renames exercises (keeping .md) and chapters', async () => {
    const renamed = await renameEntry(join(root, 'Intro.md'), 'Introduction')
    expect(renamed).toBe(join(root, 'Introduction.md'))
    expect(await renameEntry(join(root, 'Optics'), 'Waves')).toBe(join(root, 'Waves'))
    await expect(renameEntry(join(root, 'Waves'), 'Mechanics')).rejects.toThrow('already exists')
    await expect(renameEntry(join(root, 'Introduction.md'), 'a/b')).rejects.toThrow('cannot contain')
  })

  it('moves exercises and chapters, but not a chapter into itself', async () => {
    const moved = await moveEntry(join(root, 'Intro.md'), join(root, 'Optics'))
    expect(moved).toBe(join(root, 'Optics', 'Intro.md'))
    await expect(moveEntry(join(root, 'Mechanics'), join(root, 'Mechanics'))).rejects.toThrow('inside itself')
    expect(await moveEntry(join(root, 'Optics'), join(root, 'Mechanics'))).toBe(join(root, 'Mechanics', 'Optics'))
  })
})

describe('searchLibrary', () => {
  it('matches names, titles and content, ignoring case and accents', async () => {
    expect((await searchLibrary(root, 'pendulum')).map((r) => r.name)).toEqual(['Ex 10'])
    expect((await searchLibrary(root, 'CHUTE')).map((r) => r.name)).toEqual(['Ex 2'])
    const lens = await searchLibrary(root, 'accommodation')
    expect(lens.map((r) => r.name)).toEqual(['Lenses'])
    expect(lens[0].chapter).toBe('Optics')
    expect(lens[0].snippet).toContain('accommodation')
  })

  it('requires every word and lists everything for an empty query', async () => {
    expect(await searchLibrary(root, 'ball pendule')).toEqual([])
    expect((await searchLibrary(root, '')).length).toBe(4)
  })

  it('puts name matches before content matches', async () => {
    writeFileSync(join(root, 'Optics', 'Ball.md'), 'nothing')
    expect((await searchLibrary(root, 'ball')).map((r) => r.name)).toEqual(['Ball', 'Ex 2'])
  })
})
