// The lockfile may record a private npm mirror (whatever registry the developer's machine
// uses). CI runners cannot reach it, so point every tarball at the public npm registry.
// Integrity hashes are unchanged: mirrors serve the same tarballs.
import { readFileSync, writeFileSync } from 'node:fs'

const file = 'package-lock.json'
const lock = readFileSync(file, 'utf8')
const fixed = lock.replace(/"resolved": "https:\/\/[^"]*?\/npm\/registry\//g, '"resolved": "https://registry.npmjs.org/')
writeFileSync(file, fixed)
const left = fixed.match(/"resolved": "https:\/\/(?!registry\.npmjs\.org\/)[^"]*"/g) ?? []
console.log(`package-lock.json now uses registry.npmjs.org (${left.length} other URLs left)`)
if (left.length) {
  console.error(left.slice(0, 5).join('\n'))
  process.exit(1)
}
