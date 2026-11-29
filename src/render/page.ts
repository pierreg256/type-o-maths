import { parseTemplate, type DocumentMeta, type Slots } from './frontmatter'

/** A4 page geometry, shared by the preview sheet and the PDF (see theme/article.css). */
export const PAGE = {
  widthMm: 210,
  heightMm: 297,
  marginTopMm: 25,
  marginBottomMm: 25,
  marginSideMm: 22
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

function cssString(text: string): string {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ')}"`
}

/** CSS `content` value for a template, with real page counters. */
function cssContent(template: string, fields: Record<string, string>): string {
  const parts = parseTemplate(template, fields)
  return parts.map((part) => ('counter' in part ? `counter(${part.counter})` : cssString(part.text))).join(' ')
}

const MARGIN_BOX_STYLE = `font-family: 'Latin Modern', serif; font-size: 9pt; color: #333;`

/**
 * `@page` rule for printing: size, margins, and running header / footer in the page
 * margin boxes (supported natively by Chromium's print engine).
 */
export function pageCss(meta: DocumentMeta): string {
  const boxes: string[] = []
  const add = (slots: Slots, position: 'top' | 'bottom') => {
    for (const side of ['left', 'center', 'right'] as const) {
      const template = slots[side]
      if (!template) continue
      const align = side === 'center' ? 'center' : side
      const vertical = position === 'top' ? 'vertical-align: bottom; padding-bottom: 5mm;' : 'vertical-align: top; padding-top: 6mm;'
      boxes.push(
        `@${position}-${side} { content: ${cssContent(template, meta.fields)}; ${MARGIN_BOX_STYLE} text-align: ${align}; ${vertical} }`
      )
    }
  }
  add(meta.header, 'top')
  add(meta.footer, 'bottom')
  return `@page { size: A4; margin: ${PAGE.marginTopMm}mm ${PAGE.marginSideMm}mm ${PAGE.marginBottomMm}mm; ${boxes.join(' ')} }`
}

/**
 * Running header / footer for the on-screen sheet. Page counters become spans the
 * preview fills in (`{page}` = 1, `{pages}` = estimated page count).
 */
export function runningHtml(slots: Slots, meta: DocumentMeta, kind: 'header' | 'footer'): string {
  if (!slots.left && !slots.center && !slots.right) return ''
  const cell = (template: string, side: string) => {
    const html = parseTemplate(template, meta.fields)
      .map((part) =>
        'counter' in part
          ? `<span class="tom-counter-${part.counter}">1</span>`
          : escapeHtml(part.text)
      )
      .join('')
    return `<span class="tom-running-${side}">${html}</span>`
  }
  return (
    `<div class="tom-running tom-running-${kind}" aria-hidden="true">` +
    cell(slots.left, 'left') +
    cell(slots.center, 'center') +
    cell(slots.right, 'right') +
    `</div>`
  )
}

/** LaTeX `\maketitle`-like block: title, then author / class, then date. */
export function titleBlockHtml(meta: DocumentMeta): string {
  if (!meta.titleblock) return ''
  const { title, subtitle, author, class: className, date } = meta.fields
  if (!title && !author) return ''
  const byline = [author, className].filter(Boolean).map(escapeHtml).join(' — ')
  return (
    `<header class="tom-titleblock" data-line="0">` +
    (title ? `<h1 class="tom-title">${escapeHtml(title)}</h1>` : '') +
    (subtitle ? `<p class="tom-subtitle">${escapeHtml(subtitle)}</p>` : '') +
    (byline ? `<p class="tom-byline">${byline}</p>` : '') +
    (date ? `<p class="tom-date">${escapeHtml(date)}</p>` : '') +
    `</header>`
  )
}
