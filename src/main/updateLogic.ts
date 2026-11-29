/**
 * Pure helpers for the update check: reading a GitHub release, comparing versions and
 * picking the installer for this computer. No Electron here (unit-tested).
 */

export interface ReleaseAsset {
  name: string
  size: number
  /** "sha256:<hex>", given by GitHub for release assets. */
  digest: string | null
  url: string
}

export interface Release {
  version: string
  notes: string
  pageUrl: string
  assets: ReleaseAsset[]
}

/** Where installers may be downloaded from (GitHub redirects to its storage hosts). */
const ALLOWED_DOWNLOAD = /^https:\/\/github\.com\/pierreg256\/type-o-maths\/releases\/download\//

/** Reads the JSON of GitHub's "latest release" API. Returns null if it is not usable. */
export function parseRelease(json: unknown): Release | null {
  if (!json || typeof json !== 'object') return null
  const data = json as Record<string, unknown>
  if (data.draft || data.prerelease) return null
  const tag = typeof data.tag_name === 'string' ? data.tag_name : ''
  const version = tag.replace(/^v/, '')
  if (!parseVersion(version)) return null
  const assets: ReleaseAsset[] = []
  for (const raw of Array.isArray(data.assets) ? data.assets : []) {
    const asset = raw as Record<string, unknown>
    if (typeof asset.name !== 'string' || typeof asset.browser_download_url !== 'string') continue
    assets.push({
      name: asset.name,
      size: typeof asset.size === 'number' ? asset.size : 0,
      digest: typeof asset.digest === 'string' ? asset.digest : null,
      url: asset.browser_download_url
    })
  }
  return {
    version,
    notes: typeof data.body === 'string' ? data.body : '',
    pageUrl: typeof data.html_url === 'string' ? data.html_url : '',
    assets
  }
}

function parseVersion(version: string): number[] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  return match ? match.slice(1).map(Number) : null
}

/** True when `candidate` (X.Y.Z) is newer than `current`. Pre-releases are never offered. */
export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate)
  const b = parseVersion(current.replace(/-.*$/, ''))
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i]
  }
  return false
}

/**
 * The installer for this computer, as named by electron-builder:
 * `Type-o-maths-X.Y.Z-mac-arm64.dmg`, `…-mac-x64.dmg`, `…-win-x64.exe`.
 * Only files from this project's GitHub releases are accepted.
 */
export function selectAsset(
  release: Release,
  platform: string,
  arch: string,
  allowed: RegExp = ALLOWED_DOWNLOAD
): ReleaseAsset | null {
  const os = platform === 'darwin' ? 'mac' : platform === 'win32' ? 'win' : null
  if (!os) return null
  const extension = os === 'mac' ? 'dmg' : 'exe'
  const cpu = os === 'win' ? 'x64' : arch === 'arm64' ? 'arm64' : 'x64'
  const expected = `Type-o-maths-${release.version}-${os}-${cpu}.${extension}`
  const asset = release.assets.find((candidate) => candidate.name === expected)
  return asset && allowed.test(asset.url) ? asset : null
}
