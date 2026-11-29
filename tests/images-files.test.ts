import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { referencedImages, saveImage, slug } from '../src/main/images'
import { moveEntry } from '../src/main/library'

let root: string
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tom-img-'))
  mkdirSync(join(root, 'Mechanics'))
  mkdirSync(join(root, 'Optics'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('saveImage', () => {
  it('names pasted images after the exercise, without overwriting', async () => {
    const doc = join(root, 'Mechanics', 'Chute libre.md')
    expect(await saveImage(doc, png, 'image/png', null)).toBe('images/chute-libre-1.png')
    expect(await saveImage(doc, png, 'image/png', null)).toBe('images/chute-libre-2.png')
    expect(readFileSync(join(root, 'Mechanics', 'images', 'chute-libre-1.png'))).toEqual(Buffer.from(png))
  })

  it('keeps the name of dropped files', async () => {
    const doc = join(root, 'Mechanics', 'Ex.md')
    expect(await saveImage(doc, png, '', 'Schéma Circuit.PNG')).toBe('images/schema-circuit.png')
    expect(await saveImage(doc, png, '', 'Schéma Circuit.PNG')).toBe('images/schema-circuit-1.png')
    expect(await saveImage(doc, png, 'image/jpeg', 'photo.jpeg')).toBe('images/photo.jpg')
  })

  it('refuses other files and empty or huge ones', async () => {
    const doc = join(root, 'Ex.md')
    await expect(saveImage(doc, png, 'application/pdf', 'doc.pdf')).rejects.toThrow('Only PNG, JPEG')
    await expect(saveImage(doc, new Uint8Array(), 'image/png', null)).rejects.toThrow('empty')
    await expect(saveImage(doc, new Uint8Array(21 * 1024 * 1024), 'image/png', null)).rejects.toThrow('too large')
  })

  it('makes safe names', () => {
    expect(slug('Été : TD n°4 !')).toBe('ete-td-n-4')
    expect(slug('***')).toBe('image')
  })
})

describe('moving an exercise moves its images', () => {
  it('moves the images it uses, copies the shared ones, and leaves the others', async () => {
    const images = join(root, 'Mechanics', 'images')
    mkdirSync(images)
    for (const name of ['a.png', 'shared.png', 'other.png']) writeFileSync(join(images, name), name)
    writeFileSync(join(root, 'Mechanics', 'Ex 1.md'), '![](images/a.png) ![](images/shared.png){width=50%}')
    writeFileSync(join(root, 'Mechanics', 'Ex 2.md'), '![](images/shared.png) ![](images/other.png)')

    await moveEntry(join(root, 'Mechanics', 'Ex 1.md'), join(root, 'Optics'))
    expect(existsSync(join(root, 'Optics', 'Ex 1.md'))).toBe(true)
    expect(existsSync(join(root, 'Optics', 'images', 'a.png'))).toBe(true)
    expect(existsSync(join(images, 'a.png'))).toBe(false)
    expect(existsSync(join(root, 'Optics', 'images', 'shared.png'))).toBe(true)
    expect(existsSync(join(images, 'shared.png'))).toBe(true)
    expect(existsSync(join(root, 'Optics', 'images', 'other.png'))).toBe(false)
  })

  it('refuses to overwrite an image of the destination, and moves nothing', async () => {
    mkdirSync(join(root, 'Mechanics', 'images'))
    mkdirSync(join(root, 'Optics', 'images'))
    writeFileSync(join(root, 'Mechanics', 'images', 'a.png'), 'mine')
    writeFileSync(join(root, 'Optics', 'images', 'a.png'), 'theirs')
    writeFileSync(join(root, 'Mechanics', 'Ex.md'), '![](images/a.png)')
    await expect(moveEntry(join(root, 'Mechanics', 'Ex.md'), join(root, 'Optics'))).rejects.toThrow('already exists')
    expect(existsSync(join(root, 'Mechanics', 'Ex.md'))).toBe(true)
    expect(readFileSync(join(root, 'Optics', 'images', 'a.png'), 'utf8')).toBe('theirs')
  })

  it('finds the referenced images', () => {
    expect(referencedImages('![a](images/a.png) ![b](<images/b c.jpg>) ![c](https://x/y.png) ![d](images/../e.png)')).toEqual([
      'a.png',
      'b c.jpg'
    ])
  })
})
