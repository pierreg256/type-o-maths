// CI passes the base commit of a pull request or the previous reachable release tag.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const referencePath = 'site/reference.html'
const syntaxSources = [
  'src/main/config.ts',
  'src/render/frontmatter.ts',
  'src/render/paper.ts',
  'src/render/page.ts',
  'src/render/markdown.ts',
  'src/render/images.ts',
  'src/render/math.ts',
  'src/render/physics.ts',
  'src/render/graph.ts',
  'src/render/expr.ts'
]

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function content(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
}

const [mode, ref] = process.argv.slice(2)
if (!['--base', '--release'].includes(mode) || !ref || ref.startsWith('-') || process.argv.length !== 4) {
  console.error('Usage: node scripts/check-syntax-reference.mjs --base <ref> | --release <tag>')
  process.exit(2)
}

const current = readFileSync(referencePath, 'utf8')
if (!current.includes('<h1>Syntax Reference</h1>')) {
  console.error(`The syntax reference is missing from ${referencePath}.`)
  process.exit(1)
}

let base = ref
if (mode === '--release') {
  // Select from ancestors of the tagged commit, never from a tag on another branch.
  const tags = git('tag', '--merged', 'HEAD', '--list', 'v[0-9]*').split('\n').filter(tag => tag && tag !== ref)
  if (tags.length === 0) {
    console.log('Syntax reference is present for the first release.')
    process.exit(0)
  }
  base = git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*', '--exclude', ref, 'HEAD')
}
const baseCommit = git('rev-parse', '--verify', `${base}^{commit}`)
const changed = git('diff', '--name-only', baseCommit, 'HEAD', '--', ...syntaxSources)
if (!changed) {
  console.log(`No syntax implementation files changed since ${base}.`)
  process.exit(0)
}

let previous = ''
if (git('ls-tree', baseCommit, '--', referencePath)) {
  previous = git('show', `${baseCommit}:${referencePath}`)
}
if (content(previous) === content(current)) {
  console.error(`Update ${referencePath} before merging or releasing. Document changed keywords, syntax, and examples.`)
  console.error(`Syntax implementation files changed since ${base}:\n${changed}`)
  process.exit(1)
}

console.log(`Syntax reference updated since ${base}.`)
