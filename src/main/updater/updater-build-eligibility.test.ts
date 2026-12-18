import { beforeEach, describe, expect, it, vi } from 'vitest'

type FakeApp = { isPackaged: boolean; getVersion: () => string }

const electron = vi.hoisted((): { app: FakeApp } => ({
  app: { isPackaged: true, getVersion: () => '1.4.311' }
}))
vi.mock('electron', () => electron)

import { takesOrcaReleases } from './updater-build-eligibility'

describe('takesOrcaReleases', () => {
  beforeEach(() => {
    electron.app.isPackaged = true
    electron.app.getVersion = () => '1.4.311'
  })

  it('takes releases in a packaged Orca release', () => {
    expect(takesOrcaReleases()).toBe(true)
  })

  it('takes them in a packaged Orca Cy release', () => {
    electron.app.getVersion = () => '1.4.214-cy.5'
    expect(takesOrcaReleases()).toBe(true)
  })

  it('never takes them in a local build such as Orca Sessions', () => {
    electron.app.getVersion = () => '1.4.214-local.1797335919266.d2de760b2219'
    expect(takesOrcaReleases()).toBe(false)
  })

  it('never takes them unpackaged', () => {
    electron.app.isPackaged = false
    expect(takesOrcaReleases()).toBe(false)
  })
})
