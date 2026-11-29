import { parse as parseYaml } from 'yaml'
import type { Decimal } from './physics'
import { DEFAULT_PAPER, PAPER_NAMES, parsePaper, type Paper } from './paper'

/** Left / center / right slots of a running header or footer. */
export interface Slots {
  left: string
  center: string
  right: string
}

/** Document settings resolved from the app defaults, `typeomaths.yaml` files and the front matter. */
export interface DocumentMeta {
  /** Scalar values usable as `{name}` in templates (title, author, class, date, …). */
  fields: Record<string, string>
  header: Slots
  footer: Slots
  titleblock: boolean
  /** Page format of the PDF and the preview sheet (`paper:`, A4 by default). */
  paper: Paper
  /** `format: on-save` (default) tidies the source on ⌘S; `manual` only from the Edit menu. */
  format: 'on-save' | 'manual'
  lang: string
  decimal: Decimal
}

/** A `typeomaths.yaml` file (or the front matter), as raw text. */
export interface ConfigLayer {
  /** Where it comes from, for error messages. */
  source: string
  text: string
}

export interface ConfigError {
  source: string
  message: string
}

const SLOT_NAMES = ['left', 'center', 'right'] as const
const EMPTY_SLOTS: Slots = { left: '', center: '', right: '' }

/** Application defaults: no header, page numbers centred in the footer, like LaTeX `article`. */
const DEFAULTS = {
  lang: 'fr',
  decimal: ',' as Decimal,
  header: { ...EMPTY_SLOTS },
  footer: { left: '', center: '{page} / {pages}', right: '' }
}

const FRONT_MATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n?---[ \t]*(?:\r?\n|$)/

/**
 * Splits the YAML front matter from the Markdown body. The front matter is replaced by
 * blank lines so that line numbers in the body still match the source.
 */
export function splitFrontMatter(source: string): { yaml: string | null; body: string } {
  const match = FRONT_MATTER.exec(source)
  if (!match) return { yaml: null, body: source }
  const blank = match[0].replace(/[^\n]/g, '')
  return { yaml: match[1], body: blank + source.slice(match[0].length) }
}

function parseLayer(layer: ConfigLayer, errors: ConfigError[]): Record<string, unknown> {
  if (layer.text.trim() === '') return {}
  try {
    const data: unknown = parseYaml(layer.text)
    if (data === null || data === undefined) return {}
    if (typeof data !== 'object' || Array.isArray(data)) {
      errors.push({ source: layer.source, message: 'Expected "key: value" lines.' })
      return {}
    }
    return data as Record<string, unknown>
  } catch (err) {
    const message = err instanceof Error ? err.message.split('\n')[0] : String(err)
    errors.push({ source: layer.source, message })
    return {}
  }
}

function mergeSlots(base: Slots, value: unknown): Slots {
  if (value === null || value === false) return { ...EMPTY_SLOTS }
  if (typeof value !== 'object' || Array.isArray(value)) return base
  const result = { ...base }
  for (const name of SLOT_NAMES) {
    const slot = (value as Record<string, unknown>)[name]
    if (slot !== undefined) result[name] = slot === null || slot === false ? '' : String(slot)
  }
  return result
}

function formatDate(iso: string, lang: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return iso
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  try {
    return new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(date)
  } catch {
    return iso
  }
}

function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Merges the layers in order (first = lowest priority) on top of the app defaults.
 * `header` and `footer` are merged slot by slot; `header: false` removes the header.
 */
export function resolveMeta(
  layers: ConfigLayer[],
  today: Date = new Date()
): { meta: DocumentMeta; errors: ConfigError[] } {
  const errors: ConfigError[] = []
  let header = { ...DEFAULTS.header }
  let footer = { ...DEFAULTS.footer }
  const raw: Record<string, unknown> = {}
  let paperSource = ''
  let formatSource = ''

  for (const layer of layers) {
    const data = parseLayer(layer, errors)
    for (const [key, value] of Object.entries(data)) {
      if (key === 'header') header = mergeSlots(header, value)
      else if (key === 'footer') footer = mergeSlots(footer, value)
      else {
        raw[key] = value
        if (key === 'paper') paperSource = layer.source
        if (key === 'format') formatSource = layer.source
      }
    }
  }

  const lang = typeof raw.lang === 'string' && raw.lang ? raw.lang : DEFAULTS.lang
  const decimal: Decimal = raw.decimal === '.' ? '.' : DEFAULTS.decimal

  const fields: Record<string, string> = { today: formatDate(isoDay(today), lang) }
  for (const [key, value] of Object.entries(raw)) {
    if (value === null || value === undefined) continue
    if (typeof value === 'object' && !(value instanceof Date)) continue
    let text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value)
    if (key === 'date' && text === 'today') text = isoDay(today)
    fields[key] = /^\d{4}-\d{2}-\d{2}$/.test(text) ? formatDate(text, lang) : text
  }

  const titleblock = typeof raw.titleblock === 'boolean' ? raw.titleblock : 'title' in fields

  let paper = DEFAULT_PAPER
  if (raw.paper !== undefined && raw.paper !== null) {
    const parsed = parsePaper(String(raw.paper))
    if (parsed) paper = parsed
    else
      errors.push({
        source: paperSource,
        message: `Unknown paper "${String(raw.paper)}": use ${PAPER_NAMES.join(', ')} (optionally followed by "landscape"). Using A4.`
      })
  }

  let format: DocumentMeta['format'] = 'on-save'
  if (raw.format !== undefined && raw.format !== null) {
    const value = String(raw.format).trim().toLowerCase()
    if (value === 'on-save' || value === 'manual') format = value
    else
      errors.push({
        source: formatSource,
        message: `Unknown format "${String(raw.format)}": use on-save (tidy the source on ⌘S / Ctrl+S) or manual. Using on-save.`
      })
  }

  return { meta: { fields, header, footer, titleblock, paper, format, lang, decimal }, errors }
}

export type TemplatePart = { text: string } | { counter: 'page' | 'pages' }

/**
 * Splits a template such as `"{author} — page {page}"` into text and page counters.
 * Unknown `{names}` stay visible as typed, so a typo is easy to spot in the PDF.
 */
export function parseTemplate(template: string, fields: Record<string, string>): TemplatePart[] {
  const parts: TemplatePart[] = []
  let text = ''
  let last = 0
  for (const match of template.matchAll(/\{([\w-]+)\}/g)) {
    text += template.slice(last, match.index)
    last = match.index + match[0].length
    const name = match[1]
    if (name === 'page' || name === 'pages') {
      if (text) parts.push({ text })
      text = ''
      parts.push({ counter: name })
    } else {
      text += name in fields ? fields[name] : match[0]
    }
  }
  text += template.slice(last)
  if (text) parts.push({ text })
  return parts
}
