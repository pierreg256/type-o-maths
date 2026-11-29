import { describe, expect, it } from 'vitest'
import { isNewer, parseRelease, selectAsset } from '../src/main/updateLogic'

const BASE = 'https://github.com/pierreg256/type-o-maths/releases/download/v0.4.0/'
const json = {
  tag_name: 'v0.4.0',
  html_url: 'https://github.com/pierreg256/type-o-maths/releases/tag/v0.4.0',
  body: '### Added\n\n- Images',
  draft: false,
  prerelease: false,
  assets: ['mac-arm64.dmg', 'mac-x64.dmg', 'win-x64.exe'].map((suffix) => ({
    name: `Type-o-maths-0.4.0-${suffix}`,
    size: 100,
    digest: 'sha256:abc',
    browser_download_url: BASE + `Type-o-maths-0.4.0-${suffix}`
  }))
}

describe('isNewer', () => {
  it('compares semantic versions number by number', () => {
    expect(isNewer('0.4.0', '0.3.1')).toBe(true)
    expect(isNewer('0.10.0', '0.9.9')).toBe(true)
    expect(isNewer('1.0.0', '0.99.0')).toBe(true)
    expect(isNewer('0.3.1', '0.3.1')).toBe(false)
    expect(isNewer('0.3.0', '0.3.1')).toBe(false)
  })

  it('never offers a pre-release or a malformed version', () => {
    expect(isNewer('0.4.0-beta.1', '0.3.1')).toBe(false)
    expect(isNewer('latest', '0.3.1')).toBe(false)
  })
})

describe('parseRelease', () => {
  it('reads the GitHub release', () => {
    const release = parseRelease(json)!
    expect(release.version).toBe('0.4.0')
    expect(release.notes).toContain('Images')
    expect(release.assets).toHaveLength(3)
  })

  it('ignores drafts, pre-releases and garbage', () => {
    expect(parseRelease({ ...json, prerelease: true })).toBeNull()
    expect(parseRelease({ ...json, draft: true })).toBeNull()
    expect(parseRelease({ ...json, tag_name: 'nightly' })).toBeNull()
    expect(parseRelease('nope')).toBeNull()
  })
})

describe('selectAsset', () => {
  const release = parseRelease(json)!
  it('picks the installer for the platform and processor', () => {
    expect(selectAsset(release, 'darwin', 'arm64')!.name).toBe('Type-o-maths-0.4.0-mac-arm64.dmg')
    expect(selectAsset(release, 'darwin', 'x64')!.name).toBe('Type-o-maths-0.4.0-mac-x64.dmg')
    expect(selectAsset(release, 'win32', 'x64')!.name).toBe('Type-o-maths-0.4.0-win-x64.exe')
    expect(selectAsset(release, 'linux', 'x64')).toBeNull()
  })

  it('refuses installers hosted anywhere else', () => {
    const evil = parseRelease({
      ...json,
      assets: [{ ...json.assets[0], browser_download_url: 'https://example.com/Type-o-maths-0.4.0-mac-arm64.dmg' }]
    })!
    expect(selectAsset(evil, 'darwin', 'arm64')).toBeNull()
  })
})
