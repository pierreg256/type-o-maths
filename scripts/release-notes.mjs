// Prints the CHANGELOG.md section of one version (used as the GitHub release notes).
import { readFileSync } from 'node:fs'

const version = process.argv[2].replace(/^v/, '')
const lines = readFileSync('CHANGELOG.md', 'utf8').split('\n')
const start = lines.findIndex((line) => line.startsWith(`## [${version}]`))
if (start === -1) process.exit(1)
const end = lines.findIndex((line, i) => i > start && line.startsWith('## '))
console.log(lines.slice(start + 1, end === -1 ? undefined : end).join('\n').trim())
