import { describe, expect, it } from 'vitest'
import { makeTestBot } from '../../../src/shared/bots/bot.test-fixture'
import { BotCreate } from '../../../src/shared/rpc-contract/bots-params'
import { copiedBotParams, isCopyableBot } from './new-bot-copy'

const source = makeTestBot({
  id: 'support',
  name: 'Support triage',
  agent: 'claude',
  launch: { model: 'opus' },
  permissionMode: 'auto',
  avatar: 'mascot:H1',
  avatarColor: '#f4c4cf',
  avatarOutfit: 'tie',
  projectId: 'project-1'
})
const form = { name: 'Support triage 2', agent: 'claude', avatar: null, memory: false } as const

describe('what the phone sends to copy a bot', () => {
  it('carries the fields the computer leaves to the client', () => {
    const params = copiedBotParams(source, form)
    expect(params).toEqual({
      name: 'Support triage 2',
      agent: 'claude',
      launch: { model: 'opus' },
      permissionMode: 'auto',
      avatar: 'mascot:H1',
      avatarColor: '#f4c4cf',
      avatarOutfit: 'tie',
      projectId: 'project-1',
      cloneFrom: { botId: 'support' }
    })
    expect(BotCreate.safeParse(params).success).toBe(true)
  })

  it("leaves another agent on its own defaults, not the original's model", () => {
    const params = copiedBotParams(source, { ...form, agent: 'codex', memory: true })
    expect(params).not.toHaveProperty('launch')
    expect(params).not.toHaveProperty('permissionMode')
    expect(params.cloneFrom).toEqual({ botId: 'support', memory: true })
  })

  it('asks the computer for an uploaded picture, which bots.create would refuse', () => {
    const uploaded = { ...source, avatar: 'upload:abc' }
    const params = copiedBotParams(uploaded, form)
    expect(params).not.toHaveProperty('avatar')
    expect(params.cloneFrom).toEqual({ botId: 'support', picture: true })
    expect(copiedBotParams(uploaded, { ...form, avatar: 'mascot:K2' })).toMatchObject({
      avatar: 'mascot:K2',
      cloneFrom: { botId: 'support' }
    })
  })

  it("offers no teammate's bot, and none on an agent this phone can't name", () => {
    expect(isCopyableBot(source)).toBe(true)
    expect(isCopyableBot({ ...source, agent: 'agent-from-a-newer-orca' })).toBe(false)
  })
})
