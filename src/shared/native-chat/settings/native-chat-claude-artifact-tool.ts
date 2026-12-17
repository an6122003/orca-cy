/** Profiles saved before Claude's Artifact tool defaulted on hold the old default as false, which is
 *  not an opt-out; it turns on once, and the stamp keeps every later choice. */
export function normalizeClaudeArtifactToolDefaultOn(
  settings:
    | { nativeChatClaudeArtifactTool?: boolean; nativeChatClaudeArtifactToolDefaultedOn?: boolean }
    | undefined
): { nativeChatClaudeArtifactTool: boolean; nativeChatClaudeArtifactToolDefaultedOn: true } {
  return {
    nativeChatClaudeArtifactTool:
      settings?.nativeChatClaudeArtifactToolDefaultedOn === true
        ? settings.nativeChatClaudeArtifactTool !== false
        : true,
    nativeChatClaudeArtifactToolDefaultedOn: true
  }
}
