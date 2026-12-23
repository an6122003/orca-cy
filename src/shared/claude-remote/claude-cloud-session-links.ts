/** claude.ai's id for a cloud session, in either of its spellings. */
const CLOUD_SESSION_ID = /^(?:cse|session)_([A-Za-z0-9]+)$/

/** The id as claude.ai's own pages spell it; null for any other kind of session. */
export function claudeCloudSessionPageId(sessionId: string): string | null {
  const id = CLOUD_SESSION_ID.exec(sessionId)?.[1]
  return id ? `session_${id}` : null
}

/** The session's page on the web, which a phone with the Claude app opens there. */
export function claudeCloudSessionWebUrl(sessionId: string): string | null {
  const pageId = claudeCloudSessionPageId(sessionId)
  return pageId ? `https://claude.ai/code/${pageId}` : null
}
