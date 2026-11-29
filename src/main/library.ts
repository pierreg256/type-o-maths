/**
 * The library: a folder on disk whose sub-folders are chapters and whose `.md` files are
 * exercises. Plain file-system operations, independent of Electron (unit-tested).
 */
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import type { LibraryNode, SearchResult } from '@shared/api'
import { ImageError, moveExerciseImages } from './images'

const MARKDOWN = /\.(md|markdown)$/i
/** Folders that never hold exercises. `images` holds the pictures of the exercises next to it. */
const HIDDEN_FOLDERS = new Set(['node_modules', 'images'])

export class LibraryError extends Error {}

/** True when `path` is `root` itself or inside it. */
export function isInside(root: string, path: string): boolean {
  const rel = relative(resolve(root), resolve(path))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

function collator(): Intl.Collator {
  return new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
}

/** The folder tree: chapters first, then exercises, in natural order ("Ex 2" before "Ex 10"). */
export async function readTree(root: string): Promise<LibraryNode> {
  const compare = collator().compare
  async function walk(folder: string): Promise<LibraryNode[]> {
    let entries
    try {
      entries = await readdir(folder, { withFileTypes: true })
    } catch {
      return []
    }
    const folders: LibraryNode[] = []
    const files: LibraryNode[] = []
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const path = join(folder, entry.name)
      if (entry.isDirectory()) {
        if (HIDDEN_FOLDERS.has(entry.name)) continue
        folders.push({ name: entry.name, path, kind: 'folder', children: await walk(path) })
      } else if (entry.isFile() && MARKDOWN.test(entry.name)) {
        const content = await readFile(path, 'utf8').catch(() => '')
        const title = titleOf(content)
        files.push({ name: entry.name.replace(MARKDOWN, ''), path, kind: 'file', ...(title ? { title } : {}) })
      }
    }
    folders.sort((a, b) => compare(a.name, b.name))
    files.sort((a, b) => compare(a.name, b.name))
    return [...folders, ...files]
  }
  return { name: basename(root), path: root, kind: 'folder', children: await walk(root) }
}

/** Checks a chapter or exercise name typed by the user. Returns an explanation, or null if fine. */
export function nameProblem(name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed) return 'Type a name.'
  if (trimmed.startsWith('.')) return 'A name cannot start with a dot.'
  if (/[\\/:*?"<>|]/.test(trimmed)) return 'A name cannot contain \\ / : * ? " < > |'
  if (trimmed.length > 120) return 'This name is too long.'
  return null
}

function checkName(name: string): string {
  const problem = nameProblem(name)
  if (problem) throw new LibraryError(problem)
  return name.trim()
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

function withMarkdownExtension(name: string): string {
  return MARKDOWN.test(name) ? name : `${name}.md`
}

function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Starting content of a new exercise. Author, class… come from typeomaths.yaml. */
export function exerciseTemplate(title: string, today = new Date()): string {
  const yamlTitle = /[:#'"{}[\],&*!|>%@`]/.test(title) ? JSON.stringify(title) : title
  return `---\ntitle: ${yamlTitle}\ndate: ${isoDay(today)}\n---\n\n## Exercise 1\n\n`
}

export async function createExercise(folder: string, name: string, today?: Date): Promise<string> {
  const clean = checkName(name).replace(MARKDOWN, '')
  const path = join(folder, withMarkdownExtension(clean))
  try {
    await writeFile(path, exerciseTemplate(clean, today), { flag: 'wx' })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') throw new LibraryError(`"${clean}" already exists here.`)
    throw err
  }
  return path
}

export async function createChapter(parent: string, name: string): Promise<string> {
  const path = join(parent, checkName(name))
  if (await exists(path)) throw new LibraryError(`"${name.trim()}" already exists here.`)
  await mkdir(path)
  return path
}

/** Renames a chapter or an exercise (the `.md` extension is kept for exercises). */
export async function renameEntry(path: string, newName: string): Promise<string> {
  let name = checkName(newName)
  if (MARKDOWN.test(path)) name = name.replace(MARKDOWN, '') + extname(path)
  const target = join(dirname(path), name)
  if (target === path) return path
  // A change of case only ("ex 1" → "Ex 1") is allowed on case-insensitive disks.
  if (target.toLowerCase() !== path.toLowerCase() && (await exists(target))) {
    throw new LibraryError(`"${newName.trim()}" already exists here.`)
  }
  await rename(path, target)
  return target
}

/** Moves a chapter or an exercise into another chapter. */
export async function moveEntry(path: string, targetFolder: string): Promise<string> {
  if (isInside(path, targetFolder)) throw new LibraryError('A chapter cannot be moved inside itself.')
  const target = join(targetFolder, basename(path))
  if (target === path) return path
  if (await exists(target)) throw new LibraryError(`"${basename(path)}" already exists in ${basename(targetFolder)}.`)
  if (MARKDOWN.test(path)) {
    try {
      await moveExerciseImages(path, targetFolder)
    } catch (err) {
      if (err instanceof ImageError) throw new LibraryError(err.message)
      throw err
    }
  }
  await rename(path, target)
  return target
}

function normalise(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function titleOf(content: string): string | null {
  const match = /^---\r?\n[\s\S]*?^title:\s*(.+?)\s*$/m.exec(content)
  return match ? match[1].replace(/^["']|["']$/g, '') : null
}

async function listExercises(node: LibraryNode, out: string[] = []): Promise<string[]> {
  for (const child of node.children ?? []) {
    if (child.kind === 'file') out.push(child.path)
    else await listExercises(child, out)
  }
  return out
}

/**
 * Finds exercises whose name, title or text contain every word of the query (case and
 * accents ignored). Name matches come first.
 */
export async function searchLibrary(root: string, query: string, limit = 30): Promise<SearchResult[]> {
  const words = normalise(query).split(/\s+/).filter(Boolean)
  const tree = await readTree(root)
  const results: (SearchResult & { score: number })[] = []

  for (const path of await listExercises(tree)) {
    let content = ''
    try {
      content = await readFile(path, 'utf8')
    } catch {
      continue
    }
    const name = basename(path).replace(MARKDOWN, '')
    const title = titleOf(content)
    const chapter = relative(root, dirname(path))
    const head = normalise(`${name} ${title ?? ''} ${chapter}`)
    const body = normalise(content)
    if (!words.every((word) => head.includes(word) || body.includes(word))) continue

    const score = words.length === 0 ? 0 : words.filter((word) => head.includes(word)).length * 10 + 1
    let snippet = ''
    const bodyWord = words.find((word) => !head.includes(word) && body.includes(word))
    if (bodyWord) {
      const at = body.indexOf(bodyWord)
      const start = Math.max(0, at - 40)
      snippet = (start > 0 ? '…' : '') + content.slice(start, at + 60).replace(/\s+/g, ' ').trim() + '…'
    }
    results.push({ path, name, title, chapter, snippet, score })
  }

  const compare = collator().compare
  results.sort((a, b) => b.score - a.score || compare(a.chapter, b.chapter) || compare(a.name, b.name))
  return results.slice(0, limit).map(({ score: _score, ...result }) => result)
}
