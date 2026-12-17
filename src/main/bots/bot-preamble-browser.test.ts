// A bot is told it has Orca's built-in browser, and how to drive it from outside a workspace.
import { describe, expect, it } from 'vitest'
import { BOT_AGENTS } from '../../shared/bot-types'
import { BOT_ORCA_CLI, botRulesSections } from './bot-preamble'

describe('bot tools: the built-in browser', () => {
  it('names the browser, its reference and a page for every command', () => {
    for (const agent of BOT_AGENTS) {
      const { tools } = botRulesSections(agent)
      const lines = tools.split('\n').filter((line) => line.includes("Orca's built-in browser"))
      expect(lines).toHaveLength(1)
      const line = lines[0]!
      expect(line).toContain(`${BOT_ORCA_CLI} skills get orca-cli --reference browser`)
      expect(line).toContain(`${BOT_ORCA_CLI} tab create --url '<url>' --json`)
      expect(line).toContain('--page <browserPageId>')
      expect(line).not.toMatch(/--[a-z-]+ "[^"\n]*<[^>"\n]*>[^"\n]*"/)
    }
  })
})
