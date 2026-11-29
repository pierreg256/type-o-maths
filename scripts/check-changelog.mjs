// Fails unless CHANGELOG.md has a section for the version in package.json (or the one given).
// Run by `npm version` before the release commit, and by the release workflow.
import { readFileSync } from 'node:fs'

const version = process.argv[2]?.replace(/^v/, '') ?? JSON.parse(readFileSync('package.json', 'utf8')).version
const changelog = readFileSync('CHANGELOG.md', 'utf8')
if (!changelog.includes(`## [${version}]`)) {
  console.error(`CHANGELOG.md has no "## [${version}]" section. Move the "Unreleased" notes under it first.`)
  process.exit(1)
}
console.log(`CHANGELOG.md documents ${version}.`)
