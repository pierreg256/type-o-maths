// Hidden print window: renders one document with the shared pipeline, then signals the
// main process that it can call printToPDF.
import 'katex/dist/katex.min.css'
import '@render/theme/article.css'
import { renderDocument } from '@render/markdown'
import { pageCss } from '@render/page'

async function main(): Promise<void> {
  const job = await window.api.getPrintJob()
  const result = renderDocument(job.source, job.layers, { documentPath: job.documentPath })

  document.documentElement.lang = result.meta.lang
  const style = document.createElement('style')
  style.textContent = `html, body { margin: 0; background: #ffffff; } ${pageCss(result.meta)}`
  document.head.append(style)
  document.body.className = 'tom-doc'
  document.body.innerHTML = result.html

  await document.fonts.ready
  await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)))
  const { widthMm, heightMm } = result.meta.paper
  requestAnimationFrame(() => requestAnimationFrame(() => window.api.printReady({ widthMm, heightMm })))
}

void main()
