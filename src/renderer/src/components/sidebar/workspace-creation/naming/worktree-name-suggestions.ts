import {
  normalizeSuggestedName,
  projectWorkspaceUsedNames,
  selectProjectWorkspaceName,
  selectSuggestedCreatureName,
  suggestionPathBasename
} from '../../../../../../shared/worktree/naming/worktree-name-suggestion'
import {
  EMPTY_RETIRED_NAME_REGISTRY,
  type RetiredNameRegistry
} from '../../../../../../shared/worktree/naming/retired-name-registry'

type WorktreePathLike = {
  path: string
}

// Deduplicate live names across repos because the sidebar presents them together.
function collectUsedNames(worktreesByRepo: Record<string, WorktreePathLike[]>): Set<string> {
  const usedNames = new Set<string>()
  for (const worktrees of Object.values(worktreesByRepo)) {
    for (const worktree of worktrees) {
      // Share mobile’s basename normalization so both clients agree which names are taken.
      usedNames.add(normalizeSuggestedName(suggestionPathBasename(worktree.path)))
    }
  }
  return usedNames
}

/** Retire names per repo to prevent path/chat-history reuse; exhaustedTiers marks compacted spent tiers, while live dedup stays cross-repo. */
export function getSuggestedCreatureName(
  worktreesByRepo: Record<string, WorktreePathLike[]>,
  random: () => number = Math.random,
  retired: RetiredNameRegistry = EMPTY_RETIRED_NAME_REGISTRY
): string {
  const usedNames = collectUsedNames(worktreesByRepo)
  for (const retiredName of retired.names) {
    usedNames.add(normalizeSuggestedName(retiredName))
  }
  return selectSuggestedCreatureName(usedNames, random, retired.exhaustedTiers)
}

/** A blank workspace's name: its project's folder name ("news-web", "news-web-2"), or a creature
 *  name when there is no project folder to name it after. */
export function getSuggestedWorkspaceName(
  projectPath: string | null | undefined,
  worktreesByRepo: Record<string, WorktreePathLike[]>,
  random: () => number = Math.random,
  retired: RetiredNameRegistry = EMPTY_RETIRED_NAME_REGISTRY
): string {
  const paths = Object.values(worktreesByRepo).flatMap((worktrees) =>
    worktrees.map((worktree) => worktree.path)
  )
  const named = projectPath
    ? selectProjectWorkspaceName(
        projectPath,
        projectWorkspaceUsedNames(paths, projectPath),
        retired
      )
    : null
  return named ?? getSuggestedCreatureName(worktreesByRepo, random, retired)
}

export function shouldApplySuggestedName(name: string, previousSuggestedName: string): boolean {
  return !name.trim() || name === previousSuggestedName
}
