import { app } from 'electron'
import { readFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { ConfigLayerData } from '@shared/api'

export const CONFIG_FILE = 'typeomaths.yaml'

/**
 * Collects the `typeomaths.yaml` files that apply to a document: one per folder from the
 * document's folder up to the home folder (or the disk root). Outermost first, so that a
 * chapter's settings override the library's.
 */
export async function loadConfigLayers(documentPath: string | null): Promise<ConfigLayerData[]> {
  if (!documentPath) return []
  const home = app.getPath('home')
  const folders: string[] = []
  for (let dir = dirname(documentPath); ; ) {
    folders.push(dir)
    const parent = dirname(dir)
    if (dir === home || parent === dir) break
    dir = parent
  }

  const layers: ConfigLayerData[] = []
  for (const folder of folders.reverse()) {
    try {
      const text = await readFile(join(folder, CONFIG_FILE), 'utf8')
      layers.push({ source: `${basename(folder) || folder}/${CONFIG_FILE}`, text })
    } catch {
      // No settings file in this folder.
    }
  }
  return layers
}
