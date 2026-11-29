import { app } from 'electron'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import type { Appearance } from '@shared/api'

export interface Settings {
  appearance: Appearance
  lastFile: string | null
  /** Library folder (chapters and exercises). */
  libraryRoot: string | null
}

const defaults: Settings = { appearance: 'system', lastFile: null, libraryRoot: null }

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(readFileSync(settingsPath(), 'utf8')) as Partial<Settings>
    const appearance = ['system', 'light', 'dark'].includes(raw.appearance as string)
      ? (raw.appearance as Appearance)
      : defaults.appearance
    return {
      appearance,
      lastFile: typeof raw.lastFile === 'string' ? raw.lastFile : null,
      libraryRoot: typeof raw.libraryRoot === 'string' ? raw.libraryRoot : null
    }
  } catch {
    return { ...defaults }
  }
}

export function saveSettings(settings: Settings): void {
  try {
    mkdirSync(dirname(settingsPath()), { recursive: true })
    writeFileSync(settingsPath(), JSON.stringify(settings, null, 2))
  } catch (err) {
    console.error('Could not save settings', err)
  }
}
