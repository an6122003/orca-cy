// A bot is told it has Orca's built-in browser, and the guide says how to drive it from outside a workspace.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BOT_AGENTS } from '../../shared/bot-types'
import { botRulesSections } from './bot-preamble'

describe('bot tools: the built-in browser', () => {
  it('names the browser and its guide once', () => {
    for (const agent of BOT_AGENTS) {
      const { rules } = botRulesSections(agent)
      const lines = rules.split('\n').filter((line) => line.includes("Orca's built-in browser"))
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain('orca skills get orca-cli --reference browser')
    }
  })

  it('has a guide that names a page for every command and leaves sign-in to the owner', () => {
    const guide = readFileSync(
      join(import.meta.dirname, '../../cli/skills/guides/orca-cli/references/browser.md'),
      'utf8'
    )
    const bots = guide.split('\n').find((line) => line.startsWith('Bots run outside'))
    expect(bots).toContain("ORCA tab create --url '<url>' --json")
    expect(bots).toContain('--page <browserPageId>')
    expect(bots).toContain('sign-in, passkey and payment')
  })
})
