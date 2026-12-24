// New bot copying another bot: opened by Duplicate, and the pill's list in a plain New bot.
import { useEffect, useState } from 'react'
import { makeTestBot } from '../../../../../shared/bots/bot.test-fixture'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { stubBots } from '../../../component-fixtures/fixture-bots'
import { PortalContainerContext } from '../../ui/portal-container-context'
import { NewBotDialog } from '../NewBotDialog'
import { seedNewBotFixture } from '../new-bot-stage-fixture'
import { DuplicateBotDialog } from './DuplicateBotDialog'

const BOTS = [
  makeTestBot({
    id: 'support',
    name: 'Support triage',
    folder: 'support-triage',
    agent: 'claude',
    avatar: 'mascot:H1',
    avatarColor: '#f4c4cf',
    avatarOutfit: 'tie'
  }),
  makeTestBot({ id: 'reviewer', name: 'Reviewer', avatar: 'mascot:K2' }),
  makeTestBot({ id: 'perf', name: 'Perf watch', folder: 'perf-watch', avatar: 'mascot:B1' })
]

function Stage({ width, duplicate }: { width: 340 | 480; duplicate: boolean }): React.JSX.Element {
  const [box, setBox] = useState<HTMLElement | null>(null)
  const [listed, setListed] = useState(false)
  useEffect(() => {
    stubBots(BOTS)
    setListed(true)
  }, [])
  return (
    <div
      ref={setBox}
      className="relative translate-x-0 bg-background"
      style={{ width: width + 32, height: 620 }}
    >
      {box && listed ? (
        <PortalContainerContext.Provider value={box}>
          {duplicate ? (
            <DuplicateBotDialog request={{ bot: BOTS[0], key: 1 }} />
          ) : (
            <NewBotDialog open onOpenChange={() => {}} />
          )}
        </PortalContainerContext.Provider>
      ) : null}
    </div>
  )
}

const stage = (width: 340 | 480, duplicate: boolean) => ({
  width: width + 32,
  setup: seedNewBotFixture(),
  render: () => <Stage width={width} duplicate={duplicate} />
})

const openPicker = async (): Promise<void> => {
  const pill = [...document.querySelectorAll('button')].find(
    (button) => button.textContent === 'Copy from a bot'
  )
  pill?.click()
  await new Promise((resolve) => setTimeout(resolve, 300))
}

const pickFirst = async (): Promise<void> => {
  await openPicker()
  document.querySelector<HTMLElement>('[cmdk-item]')?.click()
  await new Promise((resolve) => setTimeout(resolve, 300))
}

export const duplicate = defineFixture(stage(480, true))
export const duplicateNarrow = defineFixture(stage(340, true))
export const plain = defineFixture(stage(480, false))
export const picker = defineFixture({ ...stage(480, false), interact: openPicker })
export const picked = defineFixture({ ...stage(480, false), interact: pickFirst })
