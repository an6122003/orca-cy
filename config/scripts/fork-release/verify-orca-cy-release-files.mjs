#!/usr/bin/env node
// Checks an Orca Cy release's files before they are attached: the update manifest is for this
// version and lists only these files with their real size and sha512, and every installer the
// updater downloads in blocks has its blockmap.
// Usage: node verify-orca-cy-release-files.mjs <dist-dir> <manifest> <version> <installer>...
// The first installer is the one the manifest must list.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parse } from 'yaml'

const BLOCKMAP_EXTENSIONS = ['.zip', '.dmg', '.exe']

/** Problems with one release manifest; `describeFile(name)` gives `{ size, sha512 }` or null. */
export function findReleaseFileProblems({ manifestText, version, installers, describeFile }) {
  const problems = []
  const manifest = parse(manifestText) ?? {}
  if (manifest.version !== version) {
    problems.push(`the manifest is for ${manifest.version}, not ${version}`)
  }
  const listed = Array.isArray(manifest.files) ? manifest.files : []
  if (!listed.some((file) => file.url === installers[0])) {
    problems.push(`the manifest does not list ${installers[0]}`)
  }
  if (manifest.path && !listed.some((file) => file.url === manifest.path)) {
    problems.push(`the manifest path ${manifest.path} is not one of its files`)
  }
  for (const file of listed) {
    if (!installers.includes(file.url)) {
      problems.push(`the manifest lists ${file.url}, which is not part of this release`)
      continue
    }
    const actual = describeFile(file.url)
    if (actual && (actual.size !== file.size || actual.sha512 !== file.sha512)) {
      problems.push(`${file.url} does not match its size or sha512 in the manifest`)
    }
  }
  for (const name of installers) {
    if (!describeFile(name)) {
      problems.push(`${name} is missing`)
    }
    if (
      BLOCKMAP_EXTENSIONS.some((ext) => name.endsWith(ext)) &&
      !describeFile(`${name}.blockmap`)
    ) {
      problems.push(`${name}.blockmap is missing`)
    }
  }
  return problems
}

function describeDistFile(distDir, name) {
  const path = join(distDir, name)
  if (!existsSync(path)) {
    return null
  }
  const sha512 = createHash('sha512').update(readFileSync(path)).digest('base64')
  return { size: statSync(path).size, sha512 }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const [distDir, manifestName, version, ...installers] = process.argv.slice(2)
  if (!distDir || !manifestName || !version || installers.length === 0) {
    console.error(
      'usage: verify-orca-cy-release-files.mjs <dist-dir> <manifest> <version> <installer>...'
    )
    process.exit(2)
  }
  const described = new Map()
  const problems = findReleaseFileProblems({
    manifestText: readFileSync(join(distDir, manifestName), 'utf8'),
    version,
    installers,
    describeFile: (name) => {
      if (!described.has(name)) {
        described.set(name, describeDistFile(distDir, name))
      }
      return described.get(name)
    }
  })
  if (problems.length > 0) {
    console.error(`${manifestName}:\n${problems.map((problem) => `- ${problem}`).join('\n')}`)
    process.exit(1)
  }
  console.log(`${manifestName}: ${version} with ${installers.join(', ')}`)
}
