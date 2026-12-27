/** Lời dặn và khuôn JSON cho việc soạn câu và soát đề. */
import type { Level, QuestionSpec, ReportFacts, ReportSkill, Section, Skill } from '../../src/lib/types'
import type { Prompt } from './gemini'

const SYSTEM =
  'You are an expert English teacher writing exercises for Vietnamese students. ' +
  'Write brand-new questions of your own. Never copy text from textbooks, past exam papers or any copyrighted source. ' +
  'Questions, options, passages and recordings are in English. The "explanation" field is a short explanation in Vietnamese. ' +
  'Every multiple-choice question has exactly one correct option.'

const levels: Record<Level, string> = {
  basic: 'Basic: short sentences, core vocabulary, direct questions.',
  medium: 'Intermediate: typical school test difficulty.',
  advanced: 'Advanced: needs inference and careful use of grammar, still within the syllabus.',
}

const guides: Record<Skill, string> = {
  vocab: 'Vocabulary multiple choice. Each question has 4 options; "answer" is the exact text of the correct option.',
  grammar: 'Grammar multiple choice. Each question has 4 options; "answer" is the exact text of the correct option.',
  fill:
    'Fill in the blank. "prompt" is one sentence with exactly one gap written as "____"; give enough context, or a hint in brackets, ' +
    'so that very few words fit. "answer" is the missing word; "acceptable" lists every other word that is also correct (can be empty). No options.',
  phonetics:
    'Pronunciation. "prompt" is "Choose the word whose underlined part is pronounced differently." ' +
    '4 options, each one word with the compared letters in square brackets, e.g. "c[a]t". "answer" is the exact odd option.',
  reading:
    'Reading comprehension. Write one "passage" and ask only about information stated in it. Each question has 4 options; ' +
    '"answer" is the exact correct option; "evidence" is a sentence copied word for word from the passage that proves it.',
  listening:
    'Listening. Each question has its own "audioText": what the recording says (1 to 3 natural sentences, no speaker labels). ' +
    'The question is answered only by the recording; never repeat the recording in "prompt". 3 options; ' +
    '"answer" is the exact correct option; "evidence" is copied word for word from "audioText".',
  writing:
    'Sentence writing. "prompt" gives clear instructions and cue words or a sentence to rewrite. "answer" is one model sentence; ' +
    '"acceptable" lists 2 to 4 other correct ways to write it. No options.',
  ordering:
    'Word ordering. "answer" is one correct, natural sentence of 5 to 12 words that has only one possible word order. ' +
    '"prompt" is "Put the words in the correct order." No options.',
  speaking: 'Speaking test questions asked by the examiner. "prompt" is the question, "answer" is a short sample answer.',
}

const string = { type: 'STRING' }
const options = { type: 'ARRAY', items: string }

function requiredFields(skill: Skill): string[] {
  const base = ['prompt', 'answer', 'explanation']
  if (skill === 'vocab' || skill === 'grammar' || skill === 'phonetics') return [...base, 'options']
  if (skill === 'fill' || skill === 'writing') return [...base, 'acceptable']
  if (skill === 'reading') return [...base, 'options', 'evidence']
  if (skill === 'listening') return [...base, 'options', 'evidence', 'audioText']
  return base
}

function schemaFor(skill: Skill, withId: boolean): object {
  const required = [...(withId ? ['id'] : []), ...requiredFields(skill)]
  const fields: Record<string, object> = { options, acceptable: options }
  const properties = Object.fromEntries(required.map((name) => [name, fields[name] ?? string]))
  const item = { type: 'OBJECT', properties, required }
  const reading = skill === 'reading'
  return {
    type: 'OBJECT',
    properties: { ...(reading ? { passage: string } : {}), questions: { type: 'ARRAY', items: item } },
    required: reading ? ['passage', 'questions'] : ['questions'],
  }
}

export function questionPrompt({ skill, count, level, context, passage, avoid }: QuestionSpec): Prompt {
  const lines = [
    `Syllabus: ${context}`,
    `Level: ${levels[level]}`,
    guides[skill],
    `Write exactly ${count} question(s).`,
    passage ? `Use this passage unchanged and ask only about it:\n${passage}` : '',
    avoid?.length ? `Do not repeat these existing questions:\n- ${avoid.join('\n- ')}` : '',
  ]
  return { system: SYSTEM, text: lines.filter(Boolean).join('\n\n'), json: true, schema: schemaFor(skill, false) }
}

export function auditPrompt(section: Section, level: Level, context: string): Prompt {
  const text = [
    'You are now the senior exam reviewer. Check every question below and fix any problem:',
    '1. The answer is correct and no other option can also be correct. Every item in an "acceptable" list is correct too.',
    '2. Reading questions use only information in the passage.',
    '3. Listening answers match the recording ("audioText").',
    '4. The question or instructions do not give away the answer.',
    '5. Spelling, grammar and punctuation are correct.',
    'Return every question with the same "id", unchanged if it has no problem. Do not add or remove questions.',
    `Syllabus: ${context}`,
    `Level: ${levels[level]}`,
    guides[section.skill],
    JSON.stringify({ passage: section.passage, questions: section.questions }),
  ].join('\n\n')
  return { system: SYSTEM, text, json: true, schema: schemaFor(section.skill, true) }
}

const skillNames: Record<ReportSkill, string> = { listening: 'Nghe', reading: 'Đọc', writing: 'Viết' }

/** Nhận xét cuối tháng. Chỉ có điểm và số bài, không có tên hay thông tin nào khác của học sinh. */
export function reportCommentPrompt(facts: ReportFacts): Prompt {
  const scores = (Object.keys(skillNames) as ReportSkill[]).map((skill) => {
    const score = facts.skills[skill]
    return `- ${skillNames[skill]}: ${score === null ? 'chưa có bài trong tháng' : `${score}/10`}`
  })
  const text = [
    `Kết quả tháng ${facts.month} của một học sinh (thang 10):`,
    ...scores,
    `Số bài đã nộp: ${facts.submitted}. Số bài quá hạn chưa nộp: ${facts.missed}.`,
    'Viết đúng 3 câu nhận xét bằng tiếng Việt, gọi học sinh là "em", giọng ấm áp và cụ thể theo số liệu trên:',
    '1. Khen điều em làm tốt nhất (kỹ năng điểm cao nhất, hoặc sự chăm chỉ nộp bài).',
    '2. Chỉ ra kỹ năng cần cố gắng hơn và một việc cụ thể em nên luyện.',
    '3. Một câu động viên cho tháng sau.',
    'Không dùng tên, không chào hỏi, không gạch đầu dòng, không bịa thêm thông tin ngoài số liệu. Mỗi câu dưới 30 từ.',
  ].join('\n')
  return {
    system: 'Bạn là giáo viên tiếng Anh tận tâm ở Việt Nam, đang viết nhận xét trên phiếu báo cáo tháng cho học sinh.',
    text,
    json: true,
    schema: {
      type: 'OBJECT',
      properties: { sentences: { type: 'ARRAY', items: string } },
      required: ['sentences'],
    },
  }
}

const isScore = (value: unknown) => value === null || (typeof value === 'number' && value >= 0 && value <= 10)
const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 10_000

export function isReportFacts(value: unknown): value is ReportFacts {
  if (!value || typeof value !== 'object') return false
  const facts = value as Partial<ReportFacts>
  const skills = facts.skills as Partial<Record<ReportSkill, unknown>> | undefined
  return (
    typeof facts.month === 'string' &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(facts.month) &&
    !!skills &&
    isScore(skills.listening) &&
    isScore(skills.reading) &&
    isScore(skills.writing) &&
    isCount(facts.submitted) &&
    isCount(facts.missed)
  )
}

export function isSkill(value: unknown): value is Skill {
  return typeof value === 'string' && value in guides
}
