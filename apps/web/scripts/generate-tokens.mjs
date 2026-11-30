#!/usr/bin/env node
/**
 * Generates app/assets/css/tokens.css from docs/design/tokens.json.
 * PIXEL owns tokens.json; this file only mirrors it, so no hex is ever hand-copied.
 *
 *   node scripts/generate-tokens.mjs          # write tokens.css
 *   node scripts/generate-tokens.mjs --check  # fail if tokens.css is stale
 */
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const source = resolve(here, '../../../docs/design/tokens.json')
const target = resolve(here, '../app/assets/css/tokens.css')

const tokens = JSON.parse(await readFile(source, 'utf8'))

/** Walk the token tree and collect { cssVar, light, dark, value } leaves. */
function collect(node, out = []) {
  for (const value of Object.values(node)) {
    if (!value || typeof value !== 'object') continue
    if (typeof value.cssVar === 'string') {
      out.push(value)
    } else {
      collect(value, out)
    }
  }
  return out
}

const leaves = collect(tokens)
const light = []
const dark = []
const shared = []

for (const leaf of leaves) {
  if ('light' in leaf || 'dark' in leaf) {
    light.push(`  ${leaf.cssVar}: ${leaf.light};`)
    dark.push(`  ${leaf.cssVar}: ${leaf.dark};`)
  } else if ('value' in leaf) {
    shared.push(`  ${leaf.cssVar}: ${leaf.value};`)
  }
}

const banner = `/* Generated from docs/design/tokens.json by scripts/generate-tokens.mjs.
   PIXEL owns the source; do not hand-edit this file. Run: npm run tokens -w @aftercare/web */\n`

const css = `${banner}
:root {
  color-scheme: light;
${[...shared, ...light].join('\n')}
}

[data-theme='dark'] {
  color-scheme: dark;
${dark.join('\n')}
}
`

if (process.argv.includes('--check')) {
  const current = await readFile(target, 'utf8').catch(() => '')
  if (current !== css) {
    console.error('tokens.css is out of date. Run: npm run tokens -w @aftercare/web')
    process.exit(1)
  }
  console.log(`tokens.css matches tokens.json (${leaves.length} tokens)`)
} else {
  await writeFile(target, css, 'utf8')
  console.log(`Wrote ${leaves.length} tokens to app/assets/css/tokens.css`)
}
