// How the pill shows a prompt's options: an approval's grant is its main action and each refusal
// warns; a question's suggested option stands out, its "(Recommended)" mark turned into a badge.
import { nativeChatQuestionOptionLabel } from '../native-chat/input/questions/native-chat-question-option-label'
import type { AgentJournalPromptOption } from '../agent-session/journal/agent-session-journal-types'
import type { ActionPillChoice, ActionPillTone } from './action-pill-types'

type ApprovalOption = Pick<AgentJournalPromptOption, 'id' | 'label' | 'description' | 'intent'>
type QuestionOption = Pick<AgentJournalPromptOption, 'id' | 'label' | 'description' | 'preview'>

// Only for an approval whose host names no intents; a grant or refusal reads from its first word.
const ALLOW_LABEL = /^(allow|approve|yes|accept|continue|proceed)\b/i
const DENY_LABEL = /^(deny|reject|no|decline|cancel|stop|don['’]?t)\b/i

function choiceOf(
  option: { id: string; description?: string; preview?: string },
  label: string,
  tone: ActionPillTone
): ActionPillChoice {
  return {
    id: option.id,
    label,
    ...(option.description ? { description: option.description } : {}),
    ...(option.preview ? { preview: option.preview } : {}),
    tone
  }
}

function intentTone(option: ApprovalOption, named: boolean): 'allow' | 'deny' | null {
  if (named) {
    if (option.intent === 'allow_once' || option.intent === 'allow_always') {
      return 'allow'
    }
    return option.intent === 'reject_once' || option.intent === 'reject_always' ? 'deny' : null
  }
  if (ALLOW_LABEL.test(option.label.trim())) {
    return 'allow'
  }
  return DENY_LABEL.test(option.label.trim()) ? 'deny' : null
}

/** One grant is the main action, the narrowest (once over always); the others stay quiet. */
export function approvalChoices(options: readonly ApprovalOption[]): ActionPillChoice[] {
  const named = options.some((option) => option.intent !== undefined)
  const tones = options.map((option) => intentTone(option, named))
  const once = options.findIndex(
    (option, index) => tones[index] === 'allow' && option.intent === 'allow_once'
  )
  const primary = once === -1 ? tones.indexOf('allow') : once
  return options.map((option, index) => {
    const tone = tones[index]
    return choiceOf(
      option,
      option.label,
      tone === 'deny' ? 'deny' : tone === 'allow' && index === primary ? 'allow' : 'neutral'
    )
  })
}

/** A question's option, shown without its "(Recommended)" mark; the agent's pick reads as such. */
export function questionChoice(option: QuestionOption, recommended = false): ActionPillChoice {
  const label = nativeChatQuestionOptionLabel(option.label)
  return choiceOf(option, label.shown, label.recommended || recommended ? 'recommended' : 'neutral')
}
