import { useState } from 'react'
import { Text, View } from 'react-native'
import { CircleAlert, History } from 'lucide-react-native'
import { MobileSegmentedControl } from '../components/controls/MobileSegmentedControl'
import { MobileStateView } from '../components/feedback/MobileStateView'
import { ConfirmModal } from '../components/sheets/ConfirmModal'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useNow } from '../hooks/use-now'
import { spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import {
  REMOTE_CONTROL_ORIGIN,
  groupCloudRowsByProject
} from '../../../src/shared/sessions-view/cloud-project-groups'
import type { useMobileSessionsView } from './use-mobile-sessions-view'
import {
  MobileSessionGroupHeader,
  MobileSessionMoreRow,
  MobileSessionRow
} from './MobileSessionRow'
import { cloudOfProfile, groupsOfProfile } from './sessions-profile-filter'
import { sessionAgeLabel } from './session-age'
import {
  ALL_SESSION_PROFILES,
  setSessionsProfile,
  useSessionsProfile
} from './sessions-profile-store'
import type {
  MobileSessionsViewCloudProfile,
  MobileSessionsViewCloudSession,
  MobileSessionsViewGroup,
  MobileSessionsViewRow
} from './sessions-view-operations'

// The desktop sidebar's Sessions view on the phone, drawn as the sidebar draws it: each Claude
// profile's cloud sessions, then the projects' sessions in the sidebar's order, each under a name
// that folds it away. A row opens as a chat here, as it does on the computer.

type SessionsView = ReturnType<typeof useMobileSessionsView>

function matches(text: string, query: string): boolean {
  return query === '' || text.toLowerCase().includes(query)
}

/** The search box narrows rows by title, as the desktop sidebar's filter does. */
function filtered(
  profiles: readonly MobileSessionsViewCloudProfile[],
  groups: readonly MobileSessionsViewGroup[],
  search: string
) {
  const query = search.trim().toLowerCase()
  return {
    profiles: profiles
      .map((profile) => ({
        profile,
        // Grouped before filtering, so a found sub-session stays under its parent's project.
        projects: groupCloudRowsByProject(profile.sessions, {
          depth: (session) => session.depth ?? 0,
          repository: (session) => session.project ?? null
        })
          .map((project) => ({
            ...project,
            rows: project.rows.filter((session) => matches(session.title, query))
          }))
          .filter((project) => project.rows.length > 0)
      }))
      .filter(({ projects }) => query === '' || projects.length > 0),
    groups: groups
      .map((group) => ({ ...group, rows: group.rows.filter((row) => matches(row.title, query)) }))
      .filter((group) => group.rows.length > 0)
  }
}

// Desktop shows a group's newest 20 sessions, then a Show more row.
const PAGE = 20

/** A group's first page: its newest 20 sessions with their sub-sessions, and how many it leaves out. */
function firstPage(rows: readonly MobileSessionsViewRow[]): {
  shown: readonly MobileSessionsViewRow[]
  hidden: number
} {
  let tops = 0
  for (let index = 0; index < rows.length; index += 1) {
    if (!rows[index].nested) {
      tops += 1
      if (tops > PAGE) {
        return {
          shown: rows.slice(0, index),
          hidden: rows.slice(index).filter((row) => !row.nested).length
        }
      }
    }
  }
  return { shown: rows, hidden: 0 }
}

function toggled(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(set)
  if (!next.delete(key)) {
    next.add(key)
  }
  return next
}

export function MobileSessionsViewBody({
  view,
  search = ''
}: {
  view: SessionsView
  search?: string
}) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  // One minute tick ages every row's "3h", as the computer's sidebar does.
  const now = useNow(60_000)
  const connected = view.connState === 'connected'
  // With two or more Claude Desktop profiles, a switch shows All or one, as the sidebar's does.
  const chosen = useSessionsProfile(view.hostId)
  const offered = view.switchProfiles.length >= 2 ? view.switchProfiles : []
  const profileId = offered.some((profile) => profile.id === chosen) ? chosen : null
  const { profiles, groups } = filtered(
    cloudOfProfile(view.profiles ?? [], profileId),
    groupsOfProfile(view.groups ?? [], profileId),
    search
  )
  const hostId = view.hostId
  const searching = search.trim() !== ''
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  // Long-press on an opened cloud row offers the sidebar menu's "Download again".
  const [redownload, setRedownload] = useState<{
    profile: MobileSessionsViewCloudProfile
    session: MobileSessionsViewCloudSession
  } | null>(null)

  if (view.groups === undefined && view.profiles === undefined) {
    return (
      <MobileStateView
        icon={view.error ? CircleAlert : History}
        title={
          view.error ??
          (connected
            ? t('sessionsView.loading', 'Reading sessions…')
            : t('sessionsView.offline', 'Connect to the computer to see its sessions.'))
        }
        loading={connected && !view.error}
        action={view.error ? { label: t('common.retry', 'Retry'), onPress: view.refresh } : null}
      />
    )
  }

  // A search shows every match, folded or not.
  const isOpen = (key: string) => searching || !collapsed.has(key)
  const toggle = (key: string) => setCollapsed((set) => toggled(set, key))
  const cloudRow = (
    profile: MobileSessionsViewCloudProfile,
    session: MobileSessionsViewCloudSession
  ) => {
    const id = `${profile.id}\n${session.title}`
    return (
      <MobileSessionRow
        key={id}
        title={session.title}
        state={session.state}
        agent="claude"
        depth={session.depth ?? 0}
        fork={session.fork ?? false}
        trailing={session.updated}
        busy={view.busyId === id}
        disabled={!connected}
        onPress={() => void view.openCloud(profile, session)}
        onLongPress={
          connected && session.chat ? () => setRedownload({ profile, session }) : undefined
        }
      />
    )
  }
  return (
    <>
      {offered.length > 0 && hostId ? (
        <MobileSegmentedControl
          segments={[
            { value: ALL_SESSION_PROFILES, label: t('sessionsView.allProfiles', 'All') },
            ...offered.map((profile) => ({
              value: profile.id,
              label: profile.short,
              accessibilityLabel: profile.label
            }))
          ]}
          selected={profileId ?? ALL_SESSION_PROFILES}
          onSelect={(value) => setSessionsProfile(hostId, value)}
          fill
          scrollWhenCrowded
          style={styles.profiles}
        />
      ) : null}
      {view.cloudError ? <Text style={styles.note}>{view.cloudError}</Text> : null}
      {profiles.map(({ profile, projects }, index) => {
        const key = `cloud:${profile.id}`
        return (
          <View key={key}>
            <MobileSessionGroupHeader
              label={t('sessionsView.cloudSection', 'Cloud · {{label}}', { label: profile.label })}
              cloud
              collapsed={!isOpen(key)}
              first={index === 0}
              onToggle={() => toggle(key)}
            />
            {isOpen(key) ? (
              <View style={styles.cloudRows}>
                {profile.problem ? <Text style={styles.note}>{profile.problem}</Text> : null}
                {projects.map((project, at) => {
                  const projectKey = `${key}:${project.repository ?? ''}`
                  // Without one named project, a lone "No project" would say nothing.
                  const named = projects.some((one) => one.repository !== null)
                  return (
                    <View key={projectKey}>
                      {named ? (
                        <MobileSessionGroupHeader
                          label={project.label ?? t('sessionsView.noProject', 'No project')}
                          onComputer={project.rows.some(
                            (session) => session.origin === REMOTE_CONTROL_ORIGIN
                          )}
                          collapsed={!isOpen(projectKey)}
                          first={at === 0}
                          onToggle={() => toggle(projectKey)}
                        />
                      ) : null}
                      {!named || isOpen(projectKey)
                        ? project.rows.map((session) => cloudRow(profile, session))
                        : null}
                    </View>
                  )
                })}
              </View>
            ) : null}
          </View>
        )
      })}
      {view.error ? <Text style={styles.note}>{view.error}</Text> : null}
      {view.groups === null ? (
        <Text style={styles.note}>
          {t(
            'sessionsView.openOnComputer',
            'Open the Sessions list in Orca on the computer once, and its sessions show here.'
          )}
        </Text>
      ) : null}
      {groups.map((group, index) => {
        const key = `group:${group.key}`
        const all = searching || expanded.has(key)
        const page = all ? { shown: group.rows, hidden: 0 } : firstPage(group.rows)
        return (
          <View key={key}>
            <MobileSessionGroupHeader
              label={group.label}
              mark={group.mark ?? null}
              bots={group.bots}
              collapsed={!isOpen(key)}
              first={index === 0 && profiles.length === 0}
              onToggle={() => toggle(key)}
            />
            {isOpen(key) ? (
              <>
                {page.shown.map((row) => (
                  <MobileSessionRow
                    key={row.id}
                    title={row.title}
                    state={row.state}
                    agent={row.agent}
                    depth={row.nested ? 1 : 0}
                    fork={row.fork ?? false}
                    trailing={
                      row.updatedAt === null ? null : sessionAgeLabel(row.updatedAt, now, t)
                    }
                    busy={view.busyId === row.id}
                    disabled={!connected}
                    dimmed={!row.chat && !row.resume && !row.prepareResume}
                    onPress={() => void view.openRow(row)}
                  />
                ))}
                {page.hidden > 0 || (all && !searching && firstPage(group.rows).hidden > 0) ? (
                  <MobileSessionMoreRow
                    label={
                      page.hidden > 0
                        ? t('sessionsView.showMore', 'Show {{count}} more', {
                            count: page.hidden
                          })
                        : t('sessionsView.showFewer', 'Show fewer')
                    }
                    onPress={() => setExpanded((set) => toggled(set, key))}
                  />
                ) : null}
              </>
            ) : null}
          </View>
        )
      })}
      <ConfirmModal
        visible={redownload !== null}
        title={t('sessionsView.redownloadTitle', 'Download “{{title}}” again?', {
          title: redownload?.session.title ?? ''
        })}
        message={t(
          'sessionsView.redownloadBody',
          'Its chat is replaced by a fresh copy from claude.ai, subagents included. The session on claude.ai does not change.'
        )}
        confirmLabel={t('sessionsView.redownload', 'Download again')}
        onConfirm={() => {
          const picked = redownload
          setRedownload(null)
          if (picked) {
            void view.redownloadCloud(picked.profile, picked.session)
          }
        }}
        onCancel={() => setRedownload(null)}
      />
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  note: {
    ...type.footnote,
    color: colors.textSecondary,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm
  },
  // Cloud rows sit a step in from their profile's name, as on the computer.
  cloudRows: { paddingLeft: spacing.md },
  profiles: { marginBottom: spacing.sm }
}))
