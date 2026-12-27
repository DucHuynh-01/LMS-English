/** Cấu trúc bài: chia số câu, đọc dữ liệu, kiểm tra câu bằng code. */
import type { LessonPlan, Level, Question, Section, Skill, VoiceChoice } from './types'

export const skillLabels: Record<Skill, string> = {
  listening: 'Nghe',
  phonetics: 'Ngữ âm',
  vocab: 'Từ vựng',
  grammar: 'Ngữ pháp',
  fill: 'Điền từ',
  reading: 'Đọc hiểu',
  writing: 'Viết câu',
  ordering: 'Sắp xếp từ',
  speaking: 'Nói',
}

/** Dạng bài chọn được khi soạn bài tập, theo thứ tự hiển thị */
export const lessonSkills: Skill[] = ['vocab', 'grammar', 'fill', 'reading', 'listening', 'writing', 'ordering']

export const lessonInstructions: Record<Skill, string> = {
  listening: 'Listen and choose the correct answer.',
  phonetics: 'Choose the word whose underlined part is pronounced differently.',
  vocab: 'Choose the correct word.',
  grammar: 'Choose the best answer.',
  fill: 'Complete the sentences.',
  reading: 'Read the passage and choose the correct answer.',
  writing: 'Write the sentences.',
  ordering: 'Put the words in the correct order.',
  speaking: 'Answer the questions.',
}

export const levelLabels: Record<Level, string> = {
  basic: 'Cơ bản',
  medium: 'Trung bình',
  advanced: 'Nâng cao',
}

export function isChoice(skill: Skill): boolean {
  return ['listening', 'phonetics', 'vocab', 'grammar', 'reading'].includes(skill)
}

/** Dạng có thể có nhiều đáp án đúng */
export function hasAcceptable(skill: Skill): boolean {
  return skill === 'fill' || skill === 'writing'
}

/** Chia đúng `total` câu cho các dạng, phần dư dồn cho các dạng đứng trước. */
export function planSections(total: number, skills: Skill[]): { skill: Skill; count: number }[] {
  const base = Math.floor(total / skills.length)
  const rest = total % skills.length
  return skills
    .map((skill, index) => ({ skill, count: base + (index < rest ? 1 : 0) }))
    .filter(({ count }) => count > 0)
}

export function newId(): string {
  return crypto.randomUUID().slice(0, 8)
}

/** Chỉ giữ chữ và số, để so hai đoạn văn mà không bị dấu câu làm lệch. */
export function plain(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j] as T, result[i] as T]
  }
  return result
}

/* ---------- Đọc dữ liệu từ AI hoặc Database ---------- */

type Raw = Record<string, unknown>

function record(value: unknown): Raw {
  return value && typeof value === 'object' ? (value as Raw) : {}
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

/** Realtime Database có lúc trả mảng thành object */
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value.filter((item) => item !== null) : Object.values(record(value))
}

export function normalizeQuestion(value: unknown): Question {
  const raw = record(value)
  const question: Question = { id: text(raw.id) || newId(), prompt: text(raw.prompt), answer: text(raw.answer) }
  const options = list(raw.options).map(text).filter(Boolean)
  const words = list(raw.words).map(text).filter(Boolean)
  if (options.length) question.options = options
  if (words.length) question.words = words
  const acceptable = list(raw.acceptable).map(text).filter(Boolean)
  if (acceptable.length) question.acceptable = acceptable
  for (const key of ['explanation', 'evidence', 'audioText'] as const) {
    if (text(raw[key])) question[key] = text(raw[key])
  }
  if (['Kore', 'Puck', 'device'].includes(text(raw.voice))) question.voice = text(raw.voice) as VoiceChoice
  return question
}

export function normalizeSection(value: unknown): Section {
  const raw = record(value)
  const skill = text(raw.skill) as Skill
  const section: Section = {
    id: text(raw.id) || newId(),
    skill: skill in skillLabels ? skill : 'vocab',
    title: text(raw.title),
    instruction: text(raw.instruction),
    questions: list(raw.questions).map(normalizeQuestion),
  }
  if (text(raw.part)) section.part = text(raw.part)
  if (text(raw.passage)) section.passage = text(raw.passage)
  if (raw.sections) section.sections = list(raw.sections).map(normalizeSection)
  return section
}

export function normalizeLessonPlan(value: unknown): LessonPlan {
  const raw = record(value)
  return {
    title: text(raw.title),
    audited: raw.audited === true,
    sections: list(raw.sections).map(normalizeSection),
  }
}

/** Mọi nhóm câu, kể cả nhóm lồng bên trong, theo thứ tự in ra */
export function flatSections(sections: Section[]): Section[] {
  return sections.flatMap((section) => [section, ...flatSections(section.sections ?? [])])
}

export function allQuestions(sections: Section[]): Question[] {
  return flatSections(sections).flatMap((section) => section.questions)
}

export function mapSections(sections: Section[], change: (section: Section) => Section): Section[] {
  return sections.map((section) => {
    const next = change(section)
    return next.sections ? { ...next, sections: mapSections(next.sections, change) } : next
  })
}

/* ---------- Làm sạch và kiểm tra câu ---------- */

function scramble(sentence: string): string[] {
  const words = sentence.replace(/[.?!]+$/, '').split(/\s+/).filter(Boolean)
  let mixed = shuffle(words)
  for (let i = 0; i < 5 && mixed.join(' ') === words.join(' '); i++) mixed = shuffle(words)
  return mixed
}

/** Chuẩn lại câu AI trả: bỏ chữ A. B. C., khớp đáp án với lựa chọn, tự xáo thứ tự. */
export function cleanQuestion(question: Question, skill: Skill, mix = true): Question {
  const result = { ...question }
  if (isChoice(skill)) {
    const options = (result.options ?? []).map((option) => option.replace(/^[A-D][.)]\s+/, ''))
    const letter = /^[A-D]$/.exec(result.answer)?.[0]
    const stripped = result.answer.replace(/^[A-D][.)]\s+/, '')
    result.answer =
      options.find((option) => option === stripped) ??
      options.find((option) => plain(option) === plain(stripped)) ??
      (letter ? (options[letter.charCodeAt(0) - 65] ?? stripped) : stripped)
    result.options = mix ? shuffle(options) : options
  } else {
    delete result.options
  }
  if (skill === 'ordering') {
    // Lời dặn đã nằm ở đầu phần; câu hỏi riêng dễ in lộ luôn đáp án.
    result.prompt = ''
    result.words = scramble(result.answer)
  } else delete result.words
  if (skill !== 'listening') delete result.audioText
  const others = hasAcceptable(skill)
    ? (result.acceptable ?? []).filter((item) => plain(item) !== plain(result.answer))
    : []
  if (others.length) result.acceptable = others
  else delete result.acceptable
  return result
}

/** Lý do câu không dùng được, hoặc `null` nếu đạt. */
export function questionProblem(question: Question, skill: Skill, passage?: string): string | null {
  const { prompt, answer, options, audioText, evidence } = question
  if (!prompt && skill !== 'ordering') return 'thiếu câu hỏi'
  if (!answer && skill !== 'speaking') return 'thiếu đáp án'
  if (isChoice(skill)) {
    if (!options || options.length < 2 || new Set(options).size !== options.length) return 'lựa chọn không hợp lệ'
    if (!options.includes(answer)) return 'đáp án không nằm trong lựa chọn'
  }
  if (skill === 'fill' && !prompt.includes('__')) return 'câu điền từ thiếu chỗ trống'
  if (skill === 'fill' && answer.split(/\s+/).length > 4) return 'đáp án điền từ quá dài'
  if (skill === 'ordering' && answer.split(/\s+/).length < 3) return 'câu quá ngắn'
  if (skill === 'reading') {
    if (!passage) return 'thiếu bài đọc'
    if (!evidence || !plain(passage).includes(plain(evidence))) return 'đáp án không có trong bài đọc'
  }
  if (skill === 'listening') {
    if (!audioText) return 'thiếu lời băng'
    if (!evidence || !plain(audioText).includes(plain(evidence))) return 'đáp án không khớp lời băng'
    if (plain(prompt).includes(plain(audioText))) return 'đề in cả lời băng'
  }
  return null
}

/** Bản gửi cho học sinh: bỏ mọi đáp án, giải thích, dẫn chứng và phần Nói. */
export function studentSections(sections: Section[]): Section[] {
  return sections
    .filter((section) => section.skill !== 'speaking')
    .map((section) => ({
      ...section,
      questions: section.questions.map(({ explanation: _e, evidence: _v, acceptable: _a, ...question }) => ({
        ...question,
        answer: '',
      })),
      ...(section.sections ? { sections: studentSections(section.sections) } : {}),
    }))
}
