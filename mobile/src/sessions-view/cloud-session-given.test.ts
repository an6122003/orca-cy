import { expect, it } from 'vitest'
import { withCloudSessionGiven } from './cloud-session-given'
import type { MobileSessionsViewCloudSession } from './sessions-view-operations'

const session = (title: string, botIds: string[] | null): MobileSessionsViewCloudSession => ({
  title,
  origin: 'claude.ai',
  updated: '2h ago',
  model: null,
  effort: null,
  context: null,
  state: null,
  chat: null,
  botIds
})

it("checks one bot on one profile's session and leaves the rest alone", () => {
  const profiles = [
    {
      id: 'a',
      label: 'A',
      problem: null,
      sessions: [session('Fix', ['writer']), session('New', null)]
    },
    { id: 'b', label: 'B', problem: null, sessions: [session('Fix', [])] }
  ]
  const row = { profileId: 'a', title: 'Fix', botId: 'scout' }
  const given = withCloudSessionGiven(profiles, row, true)
  expect(given.map((one) => one.sessions.map((entry) => entry.botIds))).toEqual([
    [['writer', 'scout'], null],
    [[]]
  ])
  const again = withCloudSessionGiven(given, row, true)
  expect(again[0].sessions[0].botIds).toEqual(['writer', 'scout'])
  expect(withCloudSessionGiven(given, row, false)[0].sessions[0].botIds).toEqual(['writer'])
})
