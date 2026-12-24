// New bot's "Copy from a bot" on the phone: the bots to pick from, then the picked one with what comes
// along and whether its memory does too.
import { ActionSheetModal } from '../components/sheets/ActionSheetModal'
import { LIST_FACE_SLOT, ListGroup, ListRow } from '../components/list/ListGroup'
import { SwitchRow } from '../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection } from '../settings/settings-screen-frame'
import { mobileBotAvatarSource } from './host-bot-row-facts'
import { MobileBotAvatar } from './MobileBotAvatar'
import { MobileBotTextButton } from './MobileBotTextButton'
import type { CopyableBot, NewBotCopy } from './new-bot-copy'

export function NewBotCopySheet(props: {
  visible: boolean
  copy: NewBotCopy
  onPick: (bot: CopyableBot) => void
  onClose: () => void
}) {
  const t = useMobileTranslation()
  const { bots, source } = props.copy
  return (
    <ActionSheetModal
      visible={props.visible}
      title={t('bots.clone.pick', 'Copy from a bot')}
      onClose={props.onClose}
      actions={bots.map((bot) => ({
        id: bot.id,
        label: bot.name,
        renderIcon: () => <MobileBotAvatar avatar={mobileBotAvatarSource(bot)} size={24} />,
        checked: bot.id === source?.id,
        onPress: () => props.onPick(bot)
      }))}
    />
  )
}

/** The picked bot, in place of New bot's other starting points. */
export function NewBotCopySection(props: {
  source: CopyableBot
  memory: boolean
  setMemory: (memory: boolean) => void
  busy: boolean
  onChange: () => void
  onRemove: () => void
}) {
  const t = useMobileTranslation()
  const { source } = props
  return (
    <>
      <SettingsSection
        title={t('bots.clone.copyOfTitle', 'Copy of')}
        trailing={
          <MobileBotTextButton
            label={t('common.remove', 'Remove')}
            accessibilityLabel={t('bots.clone.remove', 'Don’t copy a bot')}
            disabled={props.busy}
            onPress={props.onRemove}
          />
        }
      >
        <ListRow
          leading={<MobileBotAvatar avatar={mobileBotAvatarSource(source)} size={LIST_FACE_SLOT} />}
          title={source.name}
          navigates
          busy={props.busy}
          onPress={props.onChange}
        />
        <BotCopyMemoryRow {...props} />
      </SettingsSection>
      <BotCopyNote name={source.name} />
    </>
  )
}

function BotCopyMemoryRow(props: {
  memory: boolean
  setMemory: (memory: boolean) => void
  busy: boolean
}) {
  const t = useMobileTranslation()
  return (
    <SwitchRow
      label={t('bots.clone.memory', 'Copy its memory too')}
      value={props.memory}
      disabled={props.busy}
      onChange={props.setMemory}
    />
  )
}

/** What a copy starts with, and what stays with the original. */
function BotCopyNote({ name }: { name: string }) {
  const t = useMobileTranslation()
  return (
    <SettingsNote>
      {t(
        'bots.clone.copies',
        'Copies its instructions, skills, tools and settings. Schedules start turned off. Chats, message apps like Slack and who can ask stay with {{name}}.',
        { name }
      )}
    </SettingsNote>
  )
}

/** Duplicate's own page: the same choice and words, without the picked bot's row. */
export function BotCopyOptions(props: {
  name: string
  memory: boolean
  setMemory: (memory: boolean) => void
  busy: boolean
}) {
  return (
    <>
      <ListGroup>
        <BotCopyMemoryRow {...props} />
      </ListGroup>
      <BotCopyNote name={props.name} />
    </>
  )
}
