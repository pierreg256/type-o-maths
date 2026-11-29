/** `$$…$$` and `$…$` regions, with the same rules as the renderer's inline maths. */
export const MATH_REGION = /\$\$[\s\S]*?\$\$|(?<![\\$])\$(?![\s$])(?:\\.|[^$\\\n])+?(?<!\s)\$/g

/**
 * True when `pos` is inside maths, including a formula still being typed (`$\fr|` with no
 * closing `$` yet). Scans from the start: `$$` opens/closes display maths, `$` opens/closes
 * inline maths until the end of the line, `\$` is a literal dollar.
 */
export function isInMath(text: string, pos: number): boolean {
  let display = false
  let inline = false
  for (let i = 0; i < pos; i++) {
    const c = text[i]
    if (c === '\\') {
      i++
    } else if (c === '\n') {
      inline = false
    } else if (c === '$') {
      if (text[i + 1] === '$' && !inline) {
        display = !display
        i++
      } else if (!display) {
        inline = !inline
      }
    }
  }
  return display || inline
}
