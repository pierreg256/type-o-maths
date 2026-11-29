/** Page formats for the `paper:` setting. Dimensions in millimetres, portrait. */
export interface Paper {
  /** As written in the settings: "A4", "Letter landscape"… */
  name: string
  widthMm: number
  heightMm: number
  marginTopMm: number
  marginBottomMm: number
  marginSideMm: number
}

type Format = Omit<Paper, 'name'>

const FORMATS: Record<string, Format & { label: string }> = {
  a3: { label: 'A3', widthMm: 297, heightMm: 420, marginTopMm: 30, marginBottomMm: 30, marginSideMm: 30 },
  a4: { label: 'A4', widthMm: 210, heightMm: 297, marginTopMm: 25, marginBottomMm: 25, marginSideMm: 22 },
  a5: { label: 'A5', widthMm: 148, heightMm: 210, marginTopMm: 18, marginBottomMm: 18, marginSideMm: 15 },
  letter: { label: 'Letter', widthMm: 215.9, heightMm: 279.4, marginTopMm: 25, marginBottomMm: 25, marginSideMm: 22 },
  legal: { label: 'Legal', widthMm: 215.9, heightMm: 355.6, marginTopMm: 25, marginBottomMm: 25, marginSideMm: 22 }
}

export const PAPER_NAMES = Object.values(FORMATS).map((format) => format.label)

export const DEFAULT_PAPER = parsePaper('A4')!

/**
 * Reads a `paper:` value: a format name (A3, A4, A5, Letter, Legal, any case), optionally
 * followed by `landscape` or `portrait`. Returns null when the format is unknown.
 */
export function parsePaper(value: string): Paper | null {
  const words = value.trim().toLowerCase().split(/\s+/)
  const format = FORMATS[words[0]]
  if (!format) return null
  const orientation = words[1] ?? 'portrait'
  if (words.length > 2 || (orientation !== 'portrait' && orientation !== 'landscape')) return null
  const { label, ...size } = format
  if (orientation === 'portrait') return { name: label, ...size }
  return {
    name: `${label} landscape`,
    ...size,
    widthMm: size.heightMm,
    heightMm: size.widthMm,
    // In landscape, keep the larger margins on the long sides.
    marginTopMm: size.marginSideMm,
    marginBottomMm: size.marginSideMm,
    marginSideMm: size.marginTopMm
  }
}
