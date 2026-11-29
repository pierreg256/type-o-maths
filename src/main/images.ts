/**
 * Images of an exercise live in an `images/` folder next to it, and the Markdown refers to
 * them as `images/<name>`. Plain file-system code, independent of Electron (unit-tested).
 */
import { copyFile, mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'

export const IMAGE_FOLDER = 'images'
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024

const EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg'
}

export const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|svg)$/i

export class ImageError extends Error {}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

/** File-name-safe version of a name: letters, digits and dashes. */
export function slug(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned.slice(0, 60) || 'image'
}

/**
 * Saves image bytes for the exercise at `documentPath` and returns the Markdown path
 * (`images/…`). Pasted images are named after the exercise (`free-fall-1.png`), dropped
 * files keep their name; an existing file is never overwritten.
 */
export async function saveImage(
  documentPath: string,
  bytes: Uint8Array,
  type: string,
  originalName: string | null
): Promise<string> {
  if (bytes.length === 0) throw new ImageError('The image is empty.')
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImageError('This image is too large (more than 20 MB).')
  const fromName = originalName && IMAGE_EXTENSION.test(originalName) ? extname(originalName).toLowerCase() : null
  const extension = fromName ?? EXTENSIONS[type]
  if (!extension) throw new ImageError('Only PNG, JPEG, GIF, WebP and SVG images can be inserted.')

  const folder = join(dirname(documentPath), IMAGE_FOLDER)
  await mkdir(folder, { recursive: true })
  const stem = originalName ? slug(basename(originalName, extname(originalName))) : slug(basename(documentPath, extname(documentPath)))

  for (let n = originalName ? 0 : 1; n < 10_000; n++) {
    const name = `${stem}${n === 0 ? '' : `-${n}`}${extension === '.jpeg' ? '.jpg' : extension}`
    try {
      await writeFile(join(folder, name), bytes, { flag: 'wx' })
      return `${IMAGE_FOLDER}/${name}`
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    }
  }
  throw new ImageError('Could not find a free name for the image.')
}

/** Image files of `images/` that a Markdown text refers to (`![…](images/x.png)`). */
export function referencedImages(markdown: string): string[] {
  const names = new Set<string>()
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(\s*(?:<images\/([^>\n]+)>|images\/([^)\s]+))/g)) {
    const raw = match[1] ?? match[2]
    let name = raw
    try {
      name = decodeURIComponent(raw)
    } catch {
      // Keep the name as written.
    }
    if (!name.includes('/') && !name.includes('\\') && IMAGE_EXTENSION.test(name)) names.add(name)
  }
  return [...names]
}

/** Images used by the other exercises of the same folder (those must stay). */
async function imagesUsedBySiblings(document: string): Promise<Set<string>> {
  const used = new Set<string>()
  const folder = dirname(document)
  for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    const path = join(folder, entry.name)
    if (!entry.isFile() || path === document || !/\.(md|markdown)$/i.test(entry.name)) continue
    for (const name of referencedImages(await readFile(path, 'utf8').catch(() => ''))) used.add(name)
  }
  return used
}

/**
 * Moves the images an exercise uses along with it, so its links keep working in the new
 * chapter (images another exercise of the chapter also uses are copied instead).
 * Checks every name first: nothing moves if one would overwrite another file.
 */
export async function moveExerciseImages(fromDocument: string, toFolder: string): Promise<void> {
  const fromFolder = join(dirname(fromDocument), IMAGE_FOLDER)
  const toImages = join(toFolder, IMAGE_FOLDER)
  if (fromFolder === toImages) return
  const markdown = await readFile(fromDocument, 'utf8').catch(() => '')
  const names: string[] = []
  for (const name of referencedImages(markdown)) {
    if (await exists(join(fromFolder, name))) names.push(name)
  }
  if (names.length === 0) return
  for (const name of names) {
    if (await exists(join(toImages, name))) {
      throw new ImageError(`The image "${name}" already exists in the images of the destination chapter.`)
    }
  }
  await mkdir(toImages, { recursive: true })
  const shared = await imagesUsedBySiblings(fromDocument)
  for (const name of names) {
    if (shared.has(name)) await copyFile(join(fromFolder, name), join(toImages, name))
    else await rename(join(fromFolder, name), join(toImages, name))
  }
}
