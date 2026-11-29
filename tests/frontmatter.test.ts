import { describe, expect, it } from 'vitest'
import { parseTemplate, resolveMeta, splitFrontMatter } from '@render/frontmatter'
import { pageCss, titleBlockHtml } from '@render/page'
import { renderDocument } from '@render/markdown'

const TODAY = new Date(2026, 10, 29)

describe('splitFrontMatter', () => {
  it('extracts the YAML and blanks it in the body', () => {
    const { yaml, body } = splitFrontMatter('---\ntitle: A\nauthor: B\n---\n# H')
    expect(yaml).toBe('title: A\nauthor: B')
    expect(body).toBe('\n\n\n\n# H')
  })

  it('ignores a document without front matter', () => {
    expect(splitFrontMatter('# H\n---\n').yaml).toBeNull()
  })
})

describe('resolveMeta', () => {
  it('applies defaults: page numbers in the footer, French dates', () => {
    const { meta } = resolveMeta([], TODAY)
    expect(meta.footer.center).toBe('{page} / {pages}')
    expect(meta.header).toEqual({ left: '', center: '', right: '' })
    expect(meta.lang).toBe('fr')
    expect(meta.decimal).toBe(',')
    expect(meta.fields.today).toBe('29 novembre 2026')
  })

  it('lets inner layers override outer ones, slot by slot', () => {
    const { meta } = resolveMeta(
      [
        { source: 'root', text: 'author: Léa\nclass: MPSI 2\nheader:\n  left: "{author}"\n  right: "{date}"' },
        { source: 'chapter', text: 'class: MP*' },
        { source: 'front matter', text: 'title: Free fall\nheader:\n  right: "{title}"' }
      ],
      TODAY
    )
    expect(meta.fields).toMatchObject({ author: 'Léa', class: 'MP*', title: 'Free fall' })
    expect(meta.header).toEqual({ left: '{author}', center: '', right: '{title}' })
    expect(meta.titleblock).toBe(true)
  })

  it('removes the header or footer with false', () => {
    const { meta } = resolveMeta([{ source: 'f', text: 'footer: false' }], TODAY)
    expect(meta.footer).toEqual({ left: '', center: '', right: '' })
  })

  it('formats dates and supports date: today', () => {
    expect(resolveMeta([{ source: 'f', text: 'date: 2026-03-05' }], TODAY).meta.fields.date).toBe('5 mars 2026')
    expect(resolveMeta([{ source: 'f', text: 'date: today' }], TODAY).meta.fields.date).toBe('29 novembre 2026')
    expect(resolveMeta([{ source: 'f', text: 'lang: en\ndate: 2026-03-05' }], TODAY).meta.fields.date).toBe(
      'March 5, 2026'
    )
  })

  it('accepts decimal "." and falls back to "," otherwise', () => {
    expect(resolveMeta([{ source: 'f', text: 'decimal: "."' }]).meta.decimal).toBe('.')
    expect(resolveMeta([{ source: 'f', text: 'decimal: ";"' }]).meta.decimal).toBe(',')
  })

  it('reports invalid YAML without failing', () => {
    const { meta, errors } = resolveMeta([{ source: 'chapter/typeomaths.yaml', text: 'title: [oops' }])
    expect(errors).toHaveLength(1)
    expect(errors[0].source).toBe('chapter/typeomaths.yaml')
    expect(meta.footer.center).toBe('{page} / {pages}')
  })

  it('turns the title block off on request', () => {
    expect(resolveMeta([{ source: 'f', text: 'title: T\ntitleblock: false' }]).meta.titleblock).toBe(false)
  })
})

describe('templates', () => {
  it('fills fields and keeps page counters and unknown names', () => {
    expect(parseTemplate('{author} — {page}/{pages} {oops}', { author: 'Léa' })).toEqual([
      { text: 'Léa — ' },
      { counter: 'page' },
      { text: '/' },
      { counter: 'pages' },
      { text: ' {oops}' }
    ])
  })

  it('builds the @page rule with margin boxes', () => {
    const { meta } = resolveMeta([{ source: 'f', text: 'author: Léa "L"\nheader:\n  left: "{author}"' }])
    const css = pageCss(meta)
    expect(css).toContain('size: 210mm 297mm')
    expect(css).toContain('margin: 25mm 22mm 25mm')
    expect(css).toContain('@top-left { content: "Léa \\"L\\""')
    expect(css).toContain('@bottom-center { content: counter(page) " / " counter(pages)')
    expect(css).not.toContain('@top-right')
  })

  it('escapes the title block', () => {
    const { meta } = resolveMeta([{ source: 'f', text: 'title: "<b>x</b>"\nauthor: Léa\nclass: MPSI 2' }])
    const html = titleBlockHtml(meta)
    expect(html).toContain('&#60;b&#62;x')
    expect(html).toContain('Léa — MPSI 2')
  })
})

describe('renderDocument with settings', () => {
  it('adds the title block and running parts', () => {
    const result = renderDocument('---\ntitle: Free fall\nheader:\n  left: "{title}"\n---\nText', [
      { source: 'root', text: 'author: Léa' }
    ])
    expect(result.html).toContain('<h1 class="tom-title">Free fall</h1>')
    expect(result.headerHtml).toContain('Free fall')
    expect(result.footerHtml).toContain('tom-counter-pages')
    expect(result.configErrors).toEqual([])
  })
})

describe('paper', () => {
  it('defaults to A4 portrait', () => {
    const { meta } = resolveMeta([])
    expect(meta.paper).toMatchObject({ name: 'A4', widthMm: 210, heightMm: 297 })
  })

  it('accepts other formats, in any case, and landscape', () => {
    expect(resolveMeta([{ source: 'f', text: 'paper: letter' }]).meta.paper).toMatchObject({
      name: 'Letter',
      widthMm: 215.9,
      heightMm: 279.4
    })
    const landscape = resolveMeta([{ source: 'f', text: 'paper: A5 landscape' }]).meta.paper
    expect(landscape).toMatchObject({ name: 'A5 landscape', widthMm: 210, heightMm: 148 })
    expect(pageCss(resolveMeta([{ source: 'f', text: 'paper: A3' }]).meta)).toContain('size: 297mm 420mm')
  })

  it('inherits from typeomaths.yaml and can be overridden by the file', () => {
    const { meta } = resolveMeta([
      { source: 'root', text: 'paper: Letter' },
      { source: 'front matter', text: 'paper: A4' }
    ])
    expect(meta.paper.name).toBe('A4')
  })

  it('reports an unknown format and keeps A4', () => {
    const { meta, errors } = resolveMeta([{ source: 'Mechanics/typeomaths.yaml', text: 'paper: B5' }])
    expect(meta.paper.name).toBe('A4')
    expect(errors).toEqual([
      {
        source: 'Mechanics/typeomaths.yaml',
        message: 'Unknown paper "B5": use A3, A4, A5, Letter, Legal (optionally followed by "landscape"). Using A4.'
      }
    ])
  })
})

describe('format setting', () => {
  it('tidies on save by default, can be manual, and reports unknown values', () => {
    expect(resolveMeta([]).meta.format).toBe('on-save')
    expect(resolveMeta([{ source: 'f', text: 'format: manual' }]).meta.format).toBe('manual')
    const { meta, errors } = resolveMeta([{ source: 'Mechanics/typeomaths.yaml', text: 'format: always' }])
    expect(meta.format).toBe('on-save')
    expect(errors[0].source).toBe('Mechanics/typeomaths.yaml')
    expect(errors[0].message).toContain('Unknown format "always"')
  })
})
