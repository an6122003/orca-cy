// Settings' Duplicate bot: names a copy of this bot and makes it on the same computer; its Home opens next.
import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { BOTS_CLONE_RUNTIME_CAPABILITY } from '../../../src/shared/bot-runtime-capabilities'
import { BOT_NAME_MAX_LENGTH } from '../../../src/shared/bot-types'
import { freeBotName } from '../../../src/shared/bots/bot-template-view'
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId
} from '../../../src/shared/execution-host/execution-host'
import { TextField } from '../components/composer-input/TextField'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { triggerError, triggerSuccess } from '../platform/haptics/haptics'
import { SettingsNote } from '../settings/settings-screen-frame'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { useRouteCapability } from '../worktree/execution-hosts/use-route-capability'
import { botCreate } from './bot-sheet-operations'
import { publishHostBot, useHostBotsEntry } from './host-bot-store'
import { pairedHostIdOfBotsKey } from './host-bots-read'
import { botSaveErrorMessage } from './mobile-bot-sheet-copy'
import { BOT_HERO_FACE, MobileBotAvatar } from './MobileBotAvatar'
import { MobileBotFormHeader } from './MobileBotFormHeader'
import type { SettingsFeature, SettingsRootPage } from './MobileBotSettingsRoot'
import { BotCopyOptions } from './MobileNewBotCopy'
import { copiedBotParams, isCopyableBot } from './new-bot-copy'
import type { RouteBot } from './use-route-bot'
import { useOpenBotHome } from './use-open-bot-home'

type DuplicateSettings = {
  routeBot: RouteBot
  client: RpcClient | null
  online: boolean
  hostName: string
}

export function useBotDuplicateSettings(
  settings: DuplicateSettings,
  context: {
    banner: ReactNode
    locked: boolean
    page: SettingsRootPage | null
    setPage: (page: SettingsRootPage | null) => void
  }
): SettingsFeature {
  const t = useMobileTranslation()
  const hostClones = useRouteCapability(BOTS_CLONE_RUNTIME_CAPABILITY)
  if (!hostClones || !isCopyableBot(settings.routeBot.bot)) {
    return { rows: [], page: null }
  }
  return {
    rows: [
      {
        key: 'duplicate',
        group: 'manage',
        node: (
          <ListRow
            title={t('bots.settingsView.duplicateBot', 'Duplicate bot…')}
            disabled={context.locked}
            onPress={() => context.setPage('duplicate')}
            accessibilityRole="button"
          />
        )
      }
    ],
    page:
      context.page === 'duplicate' ? (
        <DuplicatePage
          {...settings}
          banner={context.banner}
          onClose={() => context.setPage(null)}
        />
      ) : null
  }
}

function DuplicatePage(props: DuplicateSettings & { banner: ReactNode; onClose: () => void }) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const queryClient = useQueryClient()
  const openBotHome = useOpenBotHome()
  const { client } = props
  const { bot, avatar, hostKey } = props.routeBot
  const listed = useHostBotsEntry(hostKey)?.bots
  // As the page opened, so a list read meanwhile never renames what the owner is reading.
  const [name, setName] = useState(() =>
    freeBotName(
      bot.name,
      (listed ?? [bot]).map((entry) => entry.name)
    )
  )
  const [memory, setMemory] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = name.trim() !== '' && client !== null && props.online && !creating

  const create = async () => {
    if (!ready || !isCopyableBot(bot)) {
      return
    }
    setCreating(true)
    setError(null)
    try {
      const made = botCreate.interpret(
        await botCreate.request(
          client,
          copiedBotParams(bot, { name: name.trim(), agent: bot.agent, avatar: null, memory }),
          { failWhenDisconnected: true }
        )
      ).bot
      triggerSuccess()
      publishHostBot(hostKey, made, queryClient)
      props.onClose()
      const pairedHostId = pairedHostIdOfBotsKey(hostKey)
      if (pairedHostId) {
        const executionHost =
          parseExecutionHostId(hostKey.slice(pairedHostId.length + 1))?.id ??
          LOCAL_EXECUTION_HOST_ID
        openBotHome({ pairedHostId, executionHost }, made)
      }
    } catch (failure) {
      triggerError()
      setError(botSaveErrorMessage(failure, props.hostName))
      setCreating(false)
    }
  }

  return (
    <>
      <MobileBotFormHeader
        title={t('bots.clone.duplicateTitle', 'Duplicate bot')}
        leading={{
          label: t('common.cancel', 'Cancel'),
          onPress: props.onClose,
          disabled: creating
        }}
        trailing={{
          label: t('bots.new.create', 'Create'),
          onPress: () => void create(),
          disabled: !ready,
          busy: creating
        }}
      />
      {props.banner}
      <View style={styles.hero}>
        <MobileBotAvatar avatar={avatar} size={BOT_HERO_FACE} />
      </View>
      <TextField
        value={name}
        onChangeText={setName}
        placeholder={t('bots.new.namePlaceholder', 'Name your bot')}
        maxLength={BOT_NAME_MAX_LENGTH}
        editable={!creating}
        label={t('bots.picture.nameLabel', 'Bot name')}
        returnKeyType="done"
        onSubmitEditing={() => void create()}
      />
      <View style={styles.options}>
        <BotCopyOptions name={bot.name} memory={memory} setMemory={setMemory} busy={creating} />
      </View>
      {error ? <SettingsNote error>{error}</SettingsNote> : null}
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  hero: { alignItems: 'center', paddingVertical: spacing.lg },
  options: { marginTop: spacing.lg }
}))
