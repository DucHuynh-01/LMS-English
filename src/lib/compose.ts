/** Gọi AI soạn câu và soát đề. Mọi con số đều do code đếm lại. */
import type { Auth } from 'firebase/auth'
import { callAi } from './ai'
import {
  allQuestions,
  cleanQuestion,
  newId,
  normalizeQuestion,
  plain,
  questionProblem,
  skillLabels,
} from './lesson'
import type { AiRequest, LessonPlan, Level, Question, Section, Skill } from './types'

const ROUNDS = 4

export class ComposeError extends Error {
  /** Hết lượt ngày, mất mạng…: dừng luôn, gọi tiếp cũng hỏng */
  readonly fatal: boolean
  constructor(message: string, fatal = false) {
    super(message)
    this.fatal = fatal
  }
}

async function ask(auth: Auth, request: AiRequest): Promise<unknown> {
  const result = await callAi(auth, request)
  if (!result.ok) throw new ComposeError(result.error, true)
  const start = result.text.indexOf('{')
  const end = result.text.lastIndexOf('}')
  try {
    return JSON.parse(result.text.slice(start, end + 1)) as unknown
  } catch {
    return null
  }
}

interface Reply {
  passage?: unknown
  questions?: unknown
}

const replyQuestions = (reply: unknown): unknown[] => {
  const questions = (reply as Reply | null)?.questions
  return Array.isArray(questions) ? questions : []
}

const replyPassage = (reply: unknown): string => {
  const passage = (reply as Reply | null)?.passage
  return typeof passage === 'string' ? passage.trim() : ''
}

const sameKey = (question: Question) => plain(`${question.prompt} ${question.answer} ${question.audioText ?? ''}`)

export interface SectionPlan {
  skill: Skill
  count: number
  instruction: string
  part?: string
}

interface GroupRequest {
  skill: Skill
  count: number
  level: Level
  context: string
  passage?: string
  /** Câu đã có ở nơi khác, không lấy trùng */
  existing: Question[]
}

/** Soạn đúng `count` câu: thiếu thì soạn bù, thừa thì cắt. */
async function composeQuestions(auth: Auth, request: GroupRequest) {
  const { skill, count, level, context, existing } = request
  let passage = request.passage
  const questions: Question[] = []
  const seen = new Set(existing.map(sameKey))

  for (let round = 0; round < ROUNDS && questions.length < count; round++) {
    const avoid = [...existing, ...questions].map((question) => question.audioText ?? (question.answer || question.prompt))
    const reply = await ask(auth, {
      task: 'questions',
      spec: { skill, level, context, count: count - questions.length, passage, avoid: avoid.slice(-60) },
    })
    if (skill === 'reading' && !passage) passage = replyPassage(reply) || undefined

    for (const item of replyQuestions(reply)) {
      if (questions.length === count) break
      const question = cleanQuestion({ ...normalizeQuestion(item), id: newId() }, skill)
      if (questionProblem(question, skill, passage) || seen.has(sameKey(question))) continue
      seen.add(sameKey(question))
      questions.push(question)
    }
  }

  if (questions.length !== count) {
    throw new ComposeError(
      `AI chỉ soạn được ${questions.length}/${count} câu ${skillLabels[skill]}. Hãy bấm soạn lại.`,
    )
  }
  return { questions, passage }
}

/** Gửi một nhóm câu cho "chuyên gia soát đề". Chỉ nhận bản sửa nào vẫn qua được kiểm tra bằng code. */
async function auditSection(auth: Auth, section: Section, level: Level, context: string): Promise<Section> {
  const reply = await ask(auth, { task: 'audit', level, context, section: { ...section, sections: undefined } })
  const fixes = new Map(
    replyQuestions(reply).map((item) => {
      const fix = normalizeQuestion(item)
      return [fix.id, fix]
    }),
  )
  if (!fixes.size) throw new ComposeError('AI trả kết quả soát đề không đọc được.')

  const passage = section.skill === 'reading' ? replyPassage(reply) || section.passage : section.passage
  const merge = (text: string | undefined) =>
    section.questions.map((old) => {
      const fix = fixes.get(old.id)
      if (!fix) return old
      const merged = cleanQuestion(
        { ...old, ...fix, prompt: fix.prompt || old.prompt, answer: fix.answer || old.answer },
        section.skill,
        false,
      )
      if (section.skill === 'ordering' && merged.answer === old.answer) merged.words = old.words
      return questionProblem(merged, section.skill, text) ? old : merged
    })

  const questions = merge(passage)
  // Bài đọc đã sửa mà làm câu nào đó mất dẫn chứng thì giữ bài đọc cũ.
  const broken =
    section.skill === 'reading' && questions.some((question) => questionProblem(question, 'reading', passage))
  return broken
    ? { ...section, questions: merge(section.passage) }
    : { ...section, passage, questions }
}

/** Soát cả bài. Trả bài đã sửa; `audited` chỉ bật khi mọi phần đều soát xong. */
export async function auditExam(
  auth: Auth,
  plan: LessonPlan,
  level: Level,
  context: string,
  onProgress: (message: string) => void,
): Promise<{ plan: LessonPlan; warning: string }> {
  const sections = [...plan.sections]
  let warning = ''
  for (const [index, section] of sections.entries()) {
    onProgress(`Đang soát đề ${index + 1}/${sections.length}…`)
    try {
      sections[index] = await auditSection(auth, section, level, context)
    } catch (error) {
      warning = `Chưa soát được hết đề: ${error instanceof Error ? error.message : 'lỗi không rõ'}`
      if (error instanceof ComposeError && error.fatal) break
    }
  }
  return { plan: { ...plan, sections, audited: !warning }, warning }
}

/** Soạn đủ các nhóm câu rồi tự soát đề. */
export async function composePlan(
  auth: Auth,
  title: string,
  items: SectionPlan[],
  level: Level,
  context: string,
  onProgress: (message: string) => void,
): Promise<{ plan: LessonPlan; warning: string }> {
  const sections: Section[] = []
  for (const [index, item] of items.entries()) {
    onProgress(`Đang soạn ${skillLabels[item.skill]} (${index + 1}/${items.length})…`)
    const { questions, passage } = await composeQuestions(auth, {
      skill: item.skill,
      count: item.count,
      level,
      context,
      existing: allQuestions(sections),
    })
    const section: Section = {
      id: newId(),
      skill: item.skill,
      title: skillLabels[item.skill],
      instruction: item.instruction,
      questions,
    }
    if (item.part) section.part = item.part
    if (passage) section.passage = passage
    sections.push(section)
  }

  const result = await auditExam(auth, { title, sections, audited: false }, level, context, onProgress)

  const wanted = items.reduce((sum, item) => sum + item.count, 0)
  if (allQuestions(result.plan.sections).length !== wanted) throw new ComposeError('Số câu không khớp. Hãy soạn lại.')
  return result
}

/** AI soạn lại một câu, giữ nguyên dạng và bài đọc. */
export async function replaceQuestion(
  auth: Auth,
  plan: LessonPlan,
  section: Section,
  old: Question,
  level: Level,
  context: string,
): Promise<Question> {
  const { questions } = await composeQuestions(auth, {
    skill: section.skill,
    count: 1,
    level,
    context,
    passage: section.passage,
    existing: allQuestions(plan.sections),
  })
  const fresh = questions[0] as Question
  if (old.voice) fresh.voice = old.voice
  const audited = await auditSection(auth, { ...section, questions: [fresh] }, level, context).catch(() => null)
  // Soát đề không được đổi bài đọc đang dùng chung cho các câu khác.
  return audited && audited.passage === section.passage ? (audited.questions[0] ?? fresh) : fresh
}
