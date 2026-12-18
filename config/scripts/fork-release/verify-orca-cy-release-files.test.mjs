import { describe, expect, it } from 'vitest'
import { findReleaseFileProblems } from './verify-orca-cy-release-files.mjs'

const VERSION = '1.4.214-cy.5'
const ZIP = 'Orca-Cy-1.4.214-cy.5-macos-arm64.zip'
const DMG = 'Orca-Cy-1.4.214-cy.5-macos-arm64.dmg'
const FILES = {
  [ZIP]: { size: 10, sha512: 'zip-hash' },
  [`${ZIP}.blockmap`]: { size: 1, sha512: 'zip-map' },
  [DMG]: { size: 20, sha512: 'dmg-hash' },
  [`${DMG}.blockmap`]: { size: 1, sha512: 'dmg-map' }
}

function manifest({ version = VERSION, files = [ZIP, DMG], path = ZIP } = {}) {
  const entries = files.map(
    (url) =>
      `  - url: ${url}\n    sha512: ${FILES[url]?.sha512 ?? 'x'}\n    size: ${FILES[url]?.size ?? 1}`
  )
  return `version: ${version}\nfiles:\n${entries.join('\n')}\npath: ${path}\n`
}

function problems(manifestText, { files = FILES, installers = [ZIP, DMG] } = {}) {
  return findReleaseFileProblems({
    manifestText,
    version: VERSION,
    installers,
    describeFile: (name) => files[name] ?? null
  })
}

describe('findReleaseFileProblems', () => {
  it('accepts a manifest that lists this release’s files as they are', () => {
    expect(problems(manifest())).toEqual([])
  })

  it('reports a manifest for another version', () => {
    expect(problems(manifest({ version: '1.4.214-cy.4' }))).toEqual([
      'the manifest is for 1.4.214-cy.4, not 1.4.214-cy.5'
    ])
  })

  it('reports a file whose bytes changed after the manifest was written', () => {
    const files = { ...FILES, [ZIP]: { size: 10, sha512: 'other' } }
    expect(problems(manifest(), { files })).toEqual([
      `${ZIP} does not match its size or sha512 in the manifest`
    ])
  })

  it('reports missing installers and blockmaps', () => {
    const files = Object.fromEntries(
      Object.entries(FILES).filter(([name]) => name !== `${DMG}.blockmap`)
    )
    expect(problems(manifest(), { files })).toEqual([`${DMG}.blockmap is missing`])
  })

  it('reports a manifest that leaves out the main installer or lists another one', () => {
    expect(problems(manifest({ files: [DMG], path: DMG }))).toEqual([
      `the manifest does not list ${ZIP}`
    ])
    expect(problems(manifest(), { installers: [ZIP] })).toEqual([
      `the manifest lists ${DMG}, which is not part of this release`
    ])
  })

  it('needs no blockmap for installers updated whole, such as a deb', () => {
    const deb = 'Orca-Cy-1.4.214-cy.5-linux-amd64.deb'
    const files = { [deb]: { size: 5, sha512: 'deb-hash' } }
    const text = `version: ${VERSION}\nfiles:\n  - url: ${deb}\n    sha512: deb-hash\n    size: 5\n`
    expect(problems(text, { files, installers: [deb] })).toEqual([])
  })
})
