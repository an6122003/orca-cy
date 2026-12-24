import { useState } from 'react'
import { View } from 'react-native'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { BottomDrawerModalHost } from '../components/bottom-drawer/bottom-drawer-modal-host'
import { MessageBox } from '../components/composer-input/MessageBox'
import { TextField } from '../components/composer-input/TextField'
import { ListGroup } from '../components/list/ListGroup'
import { MobileBotFormHeader } from './MobileBotFormHeader'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { triggerError, triggerSuccess } from '../platform/haptics/haptics'
import { SettingsNote } from '../settings/settings-screen-frame'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { isBotMascotId, mascotAvatar, randomMascotAvatar } from '../../../src/shared/bot-avatar'
import { BOT_PURPOSE_MAX_LENGTH, type BotProposal } from '../../../src/shared/bots/bot-proposal'
import { botTemplate } from '../../../src/shared/bots/bot-templates'
import { MobileBotTemplatesSheet } from './MobileBotTemplatesSheet'
import { MobileNewBotSources } from './MobileNewBotSources'
import { NewBotCopySheet } from './MobileNewBotCopy'
import { useNewBotCopy } from './new-bot-copy'
import { newBotCreateParams } from './new-bot-create-params'
import { MobileBotImportSheet, type BotImportFrom } from './MobileBotImportSheet'
import { MobileBotShareReceiveSheet } from './sharing/MobileBotShareReceiveSheet'
import { useBotImportSources } from './bot-import-host-reads'
import { BOT_NAME_MAX_LENGTH, type BotAgent } from '../../../src/shared/bot-types'
import { botCreate } from './bot-sheet-operations'
import type { NewBotPicker, NewBotSheetProps } from './new-bot-sheet-types'
import { mobileBotAvatarSource } from './host-bot-row-facts'
import { groupFieldStylesSheet } from '../components/composer-input/composer-input-styles'
import {
  newBotComputerNote,
  NewBotAgentRow,
  NewBotAskedAgentNote,
  keptAgent,
  NewBotAgentSheet,
  NewBotComputerSheet,
  NewBotPicture,
  NewBotImportUpdateNotice,
  NewBotPurposeUpdateNotice,
  isOlderHostPurposeRefusal,
  NewBotRunsOnRow,
  useNewBotAgentChoices,
  useOtherOrcaAccount
} from './MobileNewBotPickers'

/** New bot from the Bots list: the desktop dialog's picture, name, agent and computer. Each opening
 *  gets its own form, so a template picked and cancelled never carries into the next New bot, and a
 *  late answer lands on a form that is gone. */
export function MobileNewBotSheet(props: NewBotSheetProps) {
  const [form, setForm] = useState({ open: props.visible, key: 0 })
  if (form.open !== props.visible) {
    setForm({ open: props.visible, key: props.visible ? form.key + 1 : form.key })
  }
  return <NewBotForm key={form.key} {...props} />
}

function NewBotForm(props: NewBotSheetProps) {
  const groupFieldStyles = useThemedStyles(groupFieldStylesSheet)
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const { seed } = props
  const [typedName, setTypedName] = useState<string | null>(null)
  const [purpose, setPurpose] = useState('')
  const [computerId, setComputerId] = useState(props.computerId)
  // The owner's own pick; until then the seed's agent (`keptAgent`).
  const [picked, setPicked] = useState<BotAgent | undefined>()
  const [draftAvatar, setDraftAvatar] = useState(() =>
    seed?.proposal.mascot && isBotMascotId(seed.proposal.mascot)
      ? mascotAvatar(seed.proposal.mascot)
      : randomMascotAvatar(null)
  )
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The computer refused a longer purpose because its Orca is older: the update notice, not an error.
  const [purposeRefusedBy, setPurposeRefusedBy] = useState<string | null>(null)
  // Keep the draft intact while trying a template. An offer or handover stays pinned.
  const [choice, setChoice] = useState<{ proposal: BotProposal; avatar: string } | null>(null)
  const proposal = seed?.proposal ?? choice?.proposal
  const [picking, setPicking] = useState<NewBotPicker | null>(null)
  // While the computer makes the bot the form stays as it is, as the desktop dialog does.
  const pick = (next: NewBotPicker) => {
    if (!creating) {
      setPicking(next)
    }
  }
  // Import from another app stays under the computer and agent pickers it opens.
  const [importing, setImporting] = useState(false)
  // From a link stays under the computer and agent pickers it opens.
  const [receiving, setReceiving] = useState(false)
  const listed = props.computers.find((entry) => entry.id === computerId)
  // A chosen computer that drops out keeps its name, unreachable, so Runs on can move the draft.
  const [lastChosen, setLastChosen] = useState(listed)
  if (listed && listed !== lastChosen) {
    setLastChosen(listed)
  }
  const computer = listed ?? (computerId === lastChosen?.id ? lastChosen : undefined)
  const bots = computer ? props.botsOn(computer.id) : []
  const copy = useNewBotCopy(bots, !seed && computer?.copiesBots === true)
  const copied = copy.source
  const name = typedName ?? proposal?.name ?? copy.name
  const avatar = choice?.avatar ?? copy.avatar ?? draftAvatar
  const client = listed && listed.refusal === undefined ? props.clientFor(listed.id) : null
  const answer = useNewBotAgentChoices(client)
  const choices = answer?.agents ?? null
  const importRead = useBotImportSources(seed ? null : client)
  // The kept agent moves to the computer's default (else by rank) when it lacks it, as does none
  // kept; until it answers, the kept one shows.
  const kept = keptAgent(picked ?? copied?.agent, seed, answer)
  const agent = kept ?? answer?.defaultAgent ?? choices?.[0] ?? 'claude'
  const otherAccount = useOtherOrcaAccount(
    computer?.hostId.startsWith('runtime:') ? client : null,
    computer ? props.pairedClientFor(computer.id) : null
  )
  // Runs on shows when there is another computer to pick, and, locked, for a seed's pinned one.
  const choosesComputer = props.computers.length > 1 || seed !== undefined || !listed
  const locked = seed !== undefined || Boolean(proposal?.worktrees?.length)
  const canSwitch =
    !locked &&
    props.computers.some((entry) => entry.id !== computerId && entry.refusal === undefined)
  const trimmed = name.trim()
  const template = botTemplate(proposal?.templateId)
  // Until the computer says which agents it has, or when it has none, it makes no bot, as the desktop's New bot.
  const agentsReady = client !== null && choices !== null && choices.length > 0
  const ready = trimmed.length > 0 && agentsReady

  const startOver = () => {
    setChoice(null)
    copy.pick(null)
    setPurposeRefusedBy(null)
    setError(null)
  }
  // An import names its bot on its own page.
  const create = async (imported?: { name: string; importFrom: BotImportFrom }) => {
    if (!(imported ? agentsReady : ready) || creating || !client || !computer) {
      return
    }
    setCreating(true)
    setError(null)
    setPurposeRefusedBy(null)
    // A typed purpose seeds SOUL.md as a template's does.
    const made = proposal ?? { name: trimmed, purpose: purpose.trim() }
    try {
      const { bot } = botCreate.interpret(
        await botCreate.request(
          client,
          imported
            ? { name: imported.name, agent, avatar, importFrom: imported.importFrom }
            : newBotCreateParams(
                {
                  name: trimmed,
                  agent,
                  avatar,
                  made,
                  template,
                  templatePackages: computer.templatePackages === true,
                  seed,
                  copy
                },
                t
              )
        )
      )
      setTypedName(null)
      setPurpose('')
      startOver()
      setDraftAvatar(randomMascotAvatar(null))
      triggerSuccess()
      props.onCreated(bot, computer)
    } catch (error) {
      triggerError()
      if (isOlderHostPurposeRefusal(error, made.purpose)) {
        setPurposeRefusedBy(computer.id)
        return
      }
      setError(
        error instanceof Error ? error.message : t('bots.new.failed', 'Couldn’t create the bot')
      )
    } finally {
      setCreating(false)
    }
  }

  const leaveImport = () => {
    setError(null)
    setImporting(false)
  }
  const pictureView = (
    <NewBotPicture
      avatar={mobileBotAvatarSource(copied && !copy.avatar ? copied : { name, avatar })}
      disabled={creating}
      onShuffle={() => {
        const next = randomMascotAvatar(avatar)
        if (copied) {
          copy.setAvatar(next)
        } else if (choice) {
          setChoice({ ...choice, avatar: next })
        } else {
          setDraftAvatar(next)
        }
      }}
    />
  )
  const pickerRows = [
    ...(choosesComputer
      ? [
          <NewBotRunsOnRow
            key="runs-on"
            computer={computer}
            locked={locked || (!listed && props.computers.length === 0)}
            busy={creating}
            onPick={() => pick('computer')}
          />
        ]
      : []),
    <NewBotAgentRow
      key="agent"
      agent={agentsReady ? agent : null}
      loading={client !== null && choices === null}
      busy={creating}
      onPick={() => pick('agent')}
    />
  ]
  const note =
    computer?.refusal ??
    newBotComputerNote(t, {
      host: computer?.label ?? t('bots.link.computer', 'your computer'),
      reachable: client !== null,
      canSwitch,
      otherAccount,
      noAgents: choices?.length === 0
    })
  const pickerNote = note ? <SettingsNote>{note}</SettingsNote> : null

  return (
    // iOS cannot present over a closing sibling Modal; the form and its pickers share one.
    <BottomDrawerModalHost>
      <MobileBotTemplatesSheet
        visible={props.visible && picking === 'template'}
        botNames={picking === 'template' ? bots.map((bot) => bot.name) : []}
        onClose={() => setPicking(null)}
        onPick={(pick) => {
          setPicking(null)
          if ('blank' in pick) {
            startOver()
            return
          }
          setError(null)
          setPurposeRefusedBy(null)
          if (!trimmed) {
            setTypedName(null)
          }
          setChoice({
            proposal: pick.proposal,
            avatar: pick.proposal.mascot ? mascotAvatar(pick.proposal.mascot) : draftAvatar
          })
        }}
      />
      <NewBotCopySheet
        visible={props.visible && picking === 'copy'}
        copy={copy}
        onPick={(bot) => {
          setError(null)
          if (!trimmed) {
            setTypedName(null)
          }
          setPicked(undefined)
          copy.pick(bot)
        }}
        onClose={() => setPicking(null)}
      />
      <NewBotComputerSheet
        visible={props.visible && picking === 'computer'}
        computers={props.computers}
        chosen={computerId}
        onPick={(id) => {
          setError(null)
          setComputerId(id)
        }}
        onClose={() => setPicking(null)}
      />
      <NewBotAgentSheet
        visible={props.visible && picking === 'agent'}
        hostLabel={computer?.label ?? ''}
        agents={choices?.length ? choices : [agent]}
        chosen={agent}
        onPick={setPicked}
        onClose={() => setPicking(null)}
      />
      <MobileBotImportSheet
        // A folder or pick from one computer never goes to another.
        key={computerId ?? ''}
        visible={props.visible && importing && picking === null}
        hostLabel={computer?.label ?? ''}
        updateNotice={<NewBotImportUpdateNotice computer={computer} />}
        client={client}
        read={importRead}
        picture={pictureView}
        pickerRows={pickerRows}
        pickerNote={pickerNote}
        ready={agentsReady}
        bots={bots}
        onUpdate={
          props.onOpenBot && computer
            ? (bot, draft) => props.onOpenBot?.(bot, computer, draft)
            : null
        }
        creating={creating}
        error={error}
        onBack={leaveImport}
        onClose={leaveImport}
        onAfterClose={props.onAfterClose}
        onCreate={(importName, importFrom) => void create({ name: importName, importFrom })}
      />
      {props.onOpenBot ? (
        <MobileBotShareReceiveSheet
          visible={props.visible && receiving && picking === null}
          client={client}
          bots={bots}
          agent={agent}
          pickerRows={pickerRows}
          pickerNote={pickerNote}
          ready={agentsReady}
          onBack={() => setReceiving(false)}
          onClose={props.onClose}
          onAfterClose={props.onAfterClose}
          onCreated={(bot) => computer && props.onCreated(bot, computer)}
          onOpenBot={(bot) => computer && props.onOpenBot?.(bot, computer)}
        />
      ) : null}
      <BottomDrawer
        visible={props.visible && !importing && !receiving && picking === null}
        dismissible={!creating}
        onClose={props.onClose}
        onAfterClose={props.onAfterClose}
      >
        <MobileBotFormHeader
          title={t('bots.new.title', 'New bot')}
          subtitle={
            seed?.origin ??
            (choosesComputer
              ? undefined
              : t('bots.new.runsOnHost', 'Runs on {{host}}', { host: computer?.label ?? '' }))
          }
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
        <View style={styles.picture}>{pictureView}</View>
        <ListGroup>
          <TextField
            key="name"
            value={name}
            onChangeText={setTypedName}
            label={proposal || copied ? t('bots.picture.nameLabel', 'Bot name') : undefined}
            accessibilityLabel={t('bots.picture.nameLabel', 'Bot name')}
            placeholder={t('bots.new.namePlaceholder', 'Name your bot')}
            maxLength={BOT_NAME_MAX_LENGTH}
            autoFocus={!proposal && !trimmed}
            editable={!creating}
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => void create()}
            style={groupFieldStyles.line}
          />
          {proposal || copied ? null : (
            <MessageBox
              key="purpose"
              value={purpose}
              onChangeText={(text) => {
                setPurpose(text)
                setPurposeRefusedBy(null)
              }}
              editable={!creating}
              maxLength={BOT_PURPOSE_MAX_LENGTH}
              placeholder={t('bots.new.purposePlaceholder', 'Who it is and what it does')}
              accessibilityLabel={t('bots.new.purposeLabel', 'Identity')}
              style={groupFieldStyles.lines}
            />
          )}
          {pickerRows}
        </ListGroup>
        {pickerNote}
        <NewBotAskedAgentNote seed={seed} picked={picked} answer={answer} on={computer?.label} />
        {proposal?.worktrees?.length ? (
          <SettingsNote>
            {t('bots.new.takesOverList', 'Takes over {{names}}. Their agents keep running.', {
              names: proposal.worktrees.map((entry) => entry.name).join(', ')
            })}
          </SettingsNote>
        ) : null}
        <NewBotPurposeUpdateNotice computer={computer} refusedBy={purposeRefusedBy} />
        {error ? <SettingsNote error>{error}</SettingsNote> : null}
        {seed ? null : (
          <MobileNewBotSources
            creating={creating}
            template={template}
            importRead={importRead}
            onTemplate={() => pick('template')}
            onRemove={startOver}
            copy={copy}
            onCopy={() => pick('copy')}
            onImport={() => {
              setError(null)
              setImporting(true)
            }}
            onReceive={props.onOpenBot ? () => setReceiving(true) : undefined}
          />
        )}
      </BottomDrawer>
    </BottomDrawerModalHost>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  picture: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.lg }
}))
