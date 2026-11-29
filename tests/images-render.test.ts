import { describe, expect, it } from 'vitest'
import { renderDocument } from '@render/markdown'
import { assetUrl, resolveRelative } from '@render/images'

const doc = '/Users/lea/Physics/Mechanics/free-fall.md'

describe('images in the rendered document', () => {
  it('serves relative images from the exercise folder', () => {
    const { html } = renderDocument('Text ![ball](images/ball.png) here', [], { documentPath: doc })
    expect(html).toContain(`src="${assetUrl('/Users/lea/Physics/Mechanics/images/ball.png')}"`)
    expect(html).toContain('alt="ball"')
  })

  it('leaves web images alone and marks relative images of unsaved documents', () => {
    expect(renderDocument('![x](https://example.com/a.png)').html).toContain('src="https://example.com/a.png"')
    expect(renderDocument('![x](images/a.png)').html).toContain('class="image-unsaved"')
  })

  it('reads {width=…} after an image', () => {
    const { html } = renderDocument('![setup](images/a.png){width=60%} and text', [], { documentPath: doc })
    expect(html).toContain('style="width: 60%"')
    expect(html).not.toContain('{width')
    expect(renderDocument('![a](images/a.png){width=8cm}', [], { documentPath: doc }).html).toContain('width: 8cm')
    expect(renderDocument('![a](images/a.png){width=50}', [], { documentPath: doc }).html).toContain('width: 50%')
  })

  it('turns an image alone in its paragraph into a captioned figure', () => {
    const { html } = renderDocument('![Experimental setup](images/a.png){width=50%}', [], { documentPath: doc })
    expect(html).toMatch(/^<figure data-line="0"><img [^>]+><figcaption>Experimental setup<\/figcaption><\/figure>/)
    expect(renderDocument('See ![x](images/a.png) inline', [], { documentPath: doc }).html).not.toContain('<figure')
    expect(renderDocument('![](images/a.png)', [], { documentPath: doc }).html).not.toContain('figcaption')
  })

  it('resolves .. and encoded names', () => {
    expect(resolveRelative('/a/b/c', '../images/x%20y.png')).toBe('/a/b/images/x y.png')
    expect(resolveRelative('C:\\Lib\\Ch', 'images/x.png')).toBe('C:\\Lib\\Ch\\images\\x.png')
  })
})
