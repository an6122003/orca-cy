import { describe, expect, it } from 'vitest'
import identityJson from './orca-cy-identity.json'
import { ORCA_CY_IDENTITY, ORCA_CY_RELEASE_REPO, isOrcaCyReleaseVersion } from './orca-cy-identity'
import { compareAppVersions, isPrereleaseAppVersion } from '../app-lifecycle/identity/app-version'
import {
  APP_RELEASE_REPO,
  OFFERED_RELEASE_CHANNELS,
  RELEASE_CHANNELS,
  getReleaseNotesUrlForVersion,
  getReleaseRepoForChannel,
  getVersionChannel,
  isChannelSupportedOnPlatform
} from '../updater/release-channel'

describe('Orca Cy identity', () => {
  it('keeps the JSON twin the packaging scripts read in step', () => {
    expect(identityJson).toEqual(ORCA_CY_IDENTITY)
  })
})

describe('Orca Cy release versions', () => {
  it('accepts only <package version>-cy.<N>', () => {
    for (const version of ['1.4.214-cy.5', 'v1.4.214-cy.10', '1.4.220-cy.0']) {
      expect(isOrcaCyReleaseVersion(version)).toBe(true)
    }
    for (const version of [
      '1.4.214',
      '1.4.214-rc.1',
      '1.4.214-cy',
      '1.4.214-cy.05',
      '1.4.214-cy.5.1',
      '1.4.214-local.1797335919266.d2de760b2219',
      '1.4.214-hourly.202611281800'
    ]) {
      expect(isOrcaCyReleaseVersion(version)).toBe(false)
    }
  })

  it('orders cy releases by base version, then by number', () => {
    expect(compareAppVersions('1.4.214-cy.6', '1.4.214-cy.5')).toBeGreaterThan(0)
    expect(compareAppVersions('1.4.214-cy.10', '1.4.214-cy.9')).toBeGreaterThan(0)
    expect(compareAppVersions('1.4.220-cy.1', '1.4.214-cy.9')).toBeGreaterThan(0)
  })

  it('treats cy releases as the stable line', () => {
    expect(isPrereleaseAppVersion('1.4.214-cy.5')).toBe(false)
    expect(getVersionChannel('v1.4.214-cy.5')).toBe('stable')
    expect(getVersionChannel('1.4.214-rc.1')).toBe('rc')
  })
})

describe('Orca Cy release channels', () => {
  it('reads every channel from the fork, never from upstream Orca', () => {
    expect(APP_RELEASE_REPO).toBe('an6122003/orca-cy')
    for (const channel of RELEASE_CHANNELS) {
      expect(getReleaseRepoForChannel(channel)).toBe(ORCA_CY_RELEASE_REPO)
    }
  })

  it('offers only stable; RC, hourly and adhoc stay hidden everywhere', () => {
    expect(OFFERED_RELEASE_CHANNELS).toEqual(['stable'])
    for (const platform of ['darwin', 'win32', 'linux'] as const) {
      expect(isChannelSupportedOnPlatform('stable', platform, 'x64')).toBe(true)
      for (const channel of ['rc', 'hourly', 'adhoc'] as const) {
        expect(isChannelSupportedOnPlatform(channel, platform, 'x64')).toBe(false)
      }
    }
  })

  it('links release notes to the fork', () => {
    expect(getReleaseNotesUrlForVersion('1.4.214-cy.5')).toBe(
      'https://github.com/an6122003/orca-cy/releases/tag/v1.4.214-cy.5'
    )
    expect(getReleaseNotesUrlForVersion(null)).toBe('https://github.com/an6122003/orca-cy/releases')
  })
})
