import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const require = createRequire(import.meta.url)
const {
  ORCA_CY_ARTIFACT_NAMES,
  isLinuxElectronBuilderTarget,
  resolveOrcaCyReleaseVersion
} = require('./orca-cy-build-config.cjs')
const builderConfig = require('../../electron-builder.config.cjs')
const requireFromBuilder = createRequire(require.resolve('electron-builder/package.json'))
const requireFromLib = createRequire(requireFromBuilder.resolve('app-builder-lib/package.json'))
const { Platform } = requireFromLib('./out/core')
const { Arch } = requireFromLib('builder-util')
const { createUpdateInfoTasks, writeUpdateInfoFiles } = requireFromLib(
  './out/publish/updateInfoBuilder'
)

const workDir = mkdtempSync(join(tmpdir(), 'orca-cy-manifest-'))
afterAll(() => rmSync(workDir, { recursive: true, force: true }))

describe('resolveOrcaCyReleaseVersion', () => {
  const env = (value) => ({ ORCA_CY_RELEASE_VERSION: value })

  it('is unset for every build but a cy release', () => {
    expect(resolveOrcaCyReleaseVersion({}, '1.4.214')).toBeUndefined()
    expect(resolveOrcaCyReleaseVersion(env('  '), '1.4.214')).toBeUndefined()
  })

  it('takes the tag or the version of a cy release of this package version', () => {
    expect(resolveOrcaCyReleaseVersion(env('v1.4.214-cy.5'), '1.4.214')).toBe('1.4.214-cy.5')
    expect(resolveOrcaCyReleaseVersion(env('1.4.214-cy.12'), '1.4.214')).toBe('1.4.214-cy.12')
  })

  it('refuses another base version or a malformed number', () => {
    for (const value of ['1.4.213-cy.5', '1.4.214', '1.4.214-cy', '1.4.214-cy.05', 'cy.5']) {
      expect(() => resolveOrcaCyReleaseVersion(env(value), '1.4.214')).toThrow(/-cy\.<N>/)
    }
  })
})

describe('isLinuxElectronBuilderTarget', () => {
  it('follows the explicit target, else the host', () => {
    expect(isLinuxElectronBuilderTarget({ platform: 'darwin', argv: ['--linux'] })).toBe(true)
    expect(isLinuxElectronBuilderTarget({ platform: 'darwin', argv: ['-l', 'AppImage'] })).toBe(
      true
    )
    expect(isLinuxElectronBuilderTarget({ platform: 'linux', argv: [] })).toBe(true)
    expect(isLinuxElectronBuilderTarget({ platform: 'linux', argv: ['--win'] })).toBe(false)
    expect(isLinuxElectronBuilderTarget({ platform: 'darwin', argv: ['--mac'] })).toBe(false)
  })
})

describe('Orca Cy packaging config', () => {
  it('ships its own Mac app that keeps the Orca executable and data folder', () => {
    expect(builderConfig.appId).toBe('com.stablyai.orca')
    expect(builderConfig.mac.appId).toBe('com.annguyen.orcacy')
    expect(builderConfig.mac.extendInfo.CFBundleExecutable).toBe('Orca')
    expect(builderConfig.detectUpdateChannel).toBe(false)
    expect(builderConfig.publish).toMatchObject({ owner: 'an6122003', repo: 'orca-cy' })
  })

  it('writes latest-mac.yml for a cy release, naming its zip and version', async () => {
    const version = '1.4.214-cy.5'
    const outDir = mkdtempSync(join(workDir, 'mac-'))
    const file = ORCA_CY_ARTIFACT_NAMES.mac
      .replace('${version}', version)
      .replace('${arch}', 'arm64')
      .replace('${ext}', 'zip')
    writeFileSync(join(outDir, file), 'payload')
    const packager = {
      platform: Platform.MAC,
      appInfo: { version },
      platformSpecificBuildOptions: {},
      config: builderConfig,
      info: { metadata: {} },
      getResource: async () => null,
      emitArtifactCreated: async () => {}
    }
    const tasks = await createUpdateInfoTasks(
      { packager, file: join(outDir, file), arch: Arch.arm64, target: { outDir } },
      [builderConfig.publish]
    )
    await writeUpdateInfoFiles(tasks, packager)

    expect(readdirSync(outDir).filter((name) => name.endsWith('.yml'))).toEqual(['latest-mac.yml'])
    const manifest = parse(readFileSync(join(outDir, 'latest-mac.yml'), 'utf8'))
    expect(manifest).toMatchObject({ version, path: 'Orca-Cy-1.4.214-cy.5-macos-arm64.zip' })
  })

  it('gives the Linux AppImage a name that official Orca’s package check accepts', async () => {
    const file = join(
      workDir,
      ORCA_CY_ARTIFACT_NAMES.appImage
        .replace('${version}', '1.4.318-cy.3')
        .replace('${ext}', 'AppImage')
    )
    writeFileSync(file, 'not an AppImage', { mode: 0o755 })
    // Past the name check, it stops at the contents.
    await expect(builderConfig.artifactBuildCompleted({ file, arch: Arch.x64 })).rejects.toThrow(
      /ELF header/
    )
  })
})
