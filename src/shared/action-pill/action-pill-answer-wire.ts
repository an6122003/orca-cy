// Reads what the pill window sends back: an item id, an answer, or where it draws, checked field by
// field because the renderer is not trusted to send the shapes it was given.
import type {
  ActionPillAnswer,
  ActionPillDismissRequest,
  ActionPillQuestionAnswer,
  ActionPillShape
} from './action-pill-types'

const MAX_ID_LENGTH = 2048
const MAX_TEXT_LENGTH = 16_000
const MAX_QUESTIONS = 20
const MAX_CHOICES = 50
// No frame is wider or taller than a display; anything past this is not a real shape.
const MAX_SHAPE_EXTENT = 100_000

function isBoundedString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

export function isActionPillItemId(value: unknown): value is string {
  return isBoundedString(value, MAX_ID_LENGTH)
}

function readChoiceIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_CHOICES) {
    return null
  }
  const ids = value.filter((id): id is string => isBoundedString(id, MAX_ID_LENGTH))
  return ids.length === value.length && new Set(ids).size === ids.length ? ids : null
}

function readQuestionAnswer(value: unknown): ActionPillQuestionAnswer | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const questionId = 'questionId' in value ? value.questionId : undefined
  const choiceIds = readChoiceIds('choiceIds' in value ? value.choiceIds : undefined)
  const text = 'text' in value ? value.text : undefined
  if (
    !isBoundedString(questionId, MAX_ID_LENGTH) ||
    !choiceIds ||
    (text !== undefined && (typeof text !== 'string' || text.length > MAX_TEXT_LENGTH))
  ) {
    return null
  }
  return { questionId, choiceIds, ...(typeof text === 'string' ? { text } : {}) }
}

export function readActionPillAnswer(value: unknown): ActionPillAnswer | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const id = 'id' in value ? value.id : undefined
  const key = 'key' in value ? value.key : undefined
  const kind = 'kind' in value ? value.kind : undefined
  if (!isActionPillItemId(id) || !isBoundedString(key, MAX_ID_LENGTH)) {
    return null
  }
  if (kind === 'choice') {
    const choiceId = 'choiceId' in value ? value.choiceId : undefined
    return isBoundedString(choiceId, MAX_ID_LENGTH) ? { id, key, kind, choiceId } : null
  }
  const raw = 'answers' in value ? value.answers : undefined
  if (kind !== 'answers' || !Array.isArray(raw) || raw.length === 0 || raw.length > MAX_QUESTIONS) {
    return null
  }
  const answers = raw.map(readQuestionAnswer)
  const read = answers.filter((answer): answer is ActionPillQuestionAnswer => answer !== null)
  const questionIds = new Set(read.map((answer) => answer.questionId))
  return read.length === answers.length && questionIds.size === read.length
    ? { id, key, kind, answers: read }
    : null
}

export function readActionPillDismiss(value: unknown): ActionPillDismissRequest | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const id = 'id' in value ? value.id : undefined
  const key = 'key' in value ? value.key : undefined
  if (!isActionPillItemId(id) || (key !== undefined && !isBoundedString(key, MAX_ID_LENGTH))) {
    return null
  }
  return { id, ...(key !== undefined ? { key } : {}) }
}

function isExtent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_SHAPE_EXTENT
}

export function readActionPillShape(value: unknown): ActionPillShape | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const layoutId = 'layoutId' in value ? value.layoutId : undefined
  const x = 'x' in value ? value.x : undefined
  const y = 'y' in value ? value.y : undefined
  const width = 'width' in value ? value.width : undefined
  const height = 'height' in value ? value.height : undefined
  if (
    typeof layoutId !== 'number' ||
    !Number.isSafeInteger(layoutId) ||
    !isExtent(x) ||
    !isExtent(y) ||
    !isExtent(width) ||
    !isExtent(height) ||
    width < 0 ||
    height < 0
  ) {
    return null
  }
  return { layoutId, x, y, width, height }
}
