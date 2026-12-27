/**
 * Tách các dòng chữ của file Word thành bài tập, hoàn toàn bằng code. Mẫu mỗi câu:
 *   Câu 1: … / A. … / B. … / C. … / D. … / Đáp án: B
 * Đoạn văn nằm trước một nhóm câu là bài đọc của nhóm đó.
 */
import { lessonInstructions, newId, plain, questionProblem } from './lesson'
import type { LessonPlan, Question, Section, Skill, WordImport, WordLine } from './types'

const QUESTION = /^\s*(?:câu(?:\s*hỏi)?|question)\s*(\d+)(?!\d)(?!\s*[-–]\s*\d)\s*[:.)\-–]?\s*/i
const ANSWER = /^\s*(?:đáp\s*án(?:\s*đúng)?\s*[:.\-–]?|(?:đa|answer|key)\s*:)\s*/i
const ANSWER_INSIDE = /\s(?:đáp\s*án(?:\s*đúng)?|answer)\s*:\s*/i
const EXPLANATION = /^\s*(?:giải\s*thích|explanation)\s*[:.\-–]?\s*/i
const PART = /^\s*(?:part|phần|section|exercise|bài\s*tập|bài\s+\d|[ivx]+\.\s)/i
const INSTRUCTION =
  /^\s*(?:\d+\.\s*)?(?:read|choose|mark|circle|select|pick|find|complete|fill|look|questions?\s+\d|câu\s+\d|đọc|chọn|khoanh|tìm|hoàn thành|điền|dựa vào|em hãy|hãy)(?![\p{L}])/iu
const PRONUNCIATION = /pronounc|pronunciation|stress|phát âm|trọng âm/i

/** Đoạn chữ dài từ chừng này từ thì coi là bài đọc */
const PASSAGE_WORDS = 25
/** Lời dặn không dài hơn chừng này từ */
const INSTRUCTION_WORDS = 45

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Lấy một đoạn của dòng. Chữ gạch chân một phần đổi thành "c[a]t", đúng cách app hiện gạch chân. */
function slice(line: WordLine, from: number, to = line.text.length): string {
  const chars = [...Array(Math.max(0, to - from)).keys()].map((offset) => ({
    char: (line.text[from + offset] ?? '').replace('[', '(').replace(']', ')'),
    under: line.under[from + offset] ?? false,
  }))
  const visible = chars.filter(({ char }) => char.trim())
  const marks = visible.some(({ under }) => under) && visible.some(({ under }) => !under)
  let result = ''
  let open = false
  for (const { char, under } of chars) {
    if (marks && under !== open) {
      result += under ? '[' : ']'
      open = under
    }
    result += char
  }
  return tidy(open ? `${result}]` : result)
}

/** Vị trí các lựa chọn trong dòng, bắt đầu từ chữ `expected`. Một dòng có thể chứa cả A. B. C. D. */
function findOptions(text: string, from: number, to: number, expected: number, next: string) {
  const found: { label: number; start: number }[] = []
  // Dòng sau đã bắt đầu bằng "B." thì chữ "B." giữa dòng này chỉ là nội dung.
  const nextLabel = /^\s*([A-H])\s*[.)]/.exec(next)?.[1]
  const body = text.slice(0, to)
  let at = from
  for (let code = expected; code < 8; code++) {
    const letter = String.fromCharCode(65 + code)
    if (found.length && letter === nextLabel) break
    const pattern = found.length || expected === 0 ? `(^|\\s)${letter}\\s*[.)]\\s*` : `^(\\s*)${letter}\\s*[.)]\\s*`
    const match = new RegExp(pattern).exec(body.slice(at))
    if (!match) break
    found.push({ label: at + match.index, start: at + match.index + match[0].length })
    at += match.index + match[0].length
  }
  const first = found[0]
  if (!first) {
    // Chấp nhận "a." viết thường khi đứng đầu dòng.
    const lower = new RegExp(`^\\s*${String.fromCharCode(97 + expected)}\\s*[.)]\\s*`).exec(body.slice(from))
    return lower ? [{ label: from, start: from + lower[0].length }] : []
  }
  // "A." nằm giữa câu hỏi chỉ là lựa chọn khi có đủ cả B. và C. theo sau.
  return body.slice(from, first.label).trim() && found.length < 3 ? [] : found
}

interface Draft {
  number: number
  prompt: string[]
  options: string[]
  answer?: string
  explanation: string
  image: boolean
}

/** Khớp phần sau chữ "Đáp án:" với các lựa chọn. */
function matchAnswer(given: string, options: string[]): { answer: string; problem?: string } {
  if (!given) return { answer: '', problem: 'File chưa ghi đáp án.' }
  if (/^[A-H]\s*(?:[,;/&+]|và|and|or|hoặc)\s*[A-H](?![\p{L}])/iu.test(given)) {
    return { answer: '', problem: `File ghi nhiều đáp án (${given}), app chỉ nhận một.` }
  }
  const same = options.find((option) => plain(option) === plain(given))
  if (same) return { answer: same }
  const letter = /^\(?([A-H])(?=$|[\s.):,;\-–])[\s.):,;\-–]*/i.exec(given)
  const picked = letter ? options[(letter[1] ?? '').toUpperCase().charCodeAt(0) - 65] : undefined
  if (!letter || !picked) return { answer: '', problem: `Đáp án "${given}" không khớp lựa chọn nào.` }
  const rest = plain(given.slice(letter[0].length))
  const other = rest && options.find((option) => option !== picked && plain(option) === rest)
  return other ? { answer: '', problem: `Đáp án "${given}": chữ cái và nội dung không khớp nhau.` } : { answer: picked }
}

export function parseWord(lines: WordLine[], title: string): WordImport {
  const sections: Section[] = []
  const notes: Record<string, string> = {}
  const warnings: string[] = []
  const ignored: string[] = []
  let waiting: WordLine[] = []
  let current: Draft | null = null
  let afterBlank = false
  let lastNumber = 0

  /** Các dòng nằm ngoài câu hỏi: tên phần, lời dặn hoặc bài đọc của nhóm câu sắp tới. */
  function openSection() {
    const items = waiting.map((line) => {
      const text = tidy(line.text)
      const kind = PART.test(text) && countWords(text) <= INSTRUCTION_WORDS
        ? 'part'
        : INSTRUCTION.test(text) && countWords(text) <= INSTRUCTION_WORDS
          ? 'instruction'
          : 'text'
      return { text, kind }
    })
    if (waiting.some((line) => line.image)) {
      warnings.push(`Có hình nằm trước câu ${current?.number ?? ''}. App chưa hiện được hình.`)
    }
    waiting = []

    const lead = items.findIndex(({ kind }) => kind !== 'text')
    const texts = items.filter(({ kind }) => kind === 'text')
    const afterLead = items.slice(Math.max(0, lead)).filter(({ kind }) => kind === 'text')
    const instruction = items.filter(({ kind }) => kind === 'instruction').map(({ text }) => text).join(' ')
    const part = items.findLast(({ kind }) => kind === 'part')?.text
    const minimum = /read|đọc/i.test(instruction) ? 10 : PASSAGE_WORDS
    const isPassage = (list: { text: string }[]) => countWords(list.map(({ text }) => text).join(' ')) >= minimum
    // Tên trung tâm, họ tên học sinh… ở đầu trang không thuộc bài đọc.
    const chosen = isPassage(afterLead) ? afterLead : isPassage(texts) ? texts : []
    ignored.push(...texts.filter((item) => !chosen.includes(item)).map(({ text }) => text).filter(Boolean))

    if (sections.length && !part && !instruction && !chosen.length) return
    const passage = chosen.map(({ text }) => text).join('\n')
    const skill: Skill = passage ? 'reading' : PRONUNCIATION.test(instruction) ? 'phonetics' : 'grammar'
    sections.push({
      id: newId(),
      skill,
      title: '',
      instruction: instruction || lessonInstructions[skill],
      questions: [],
      ...(part ? { part } : {}),
      ...(passage ? { passage } : {}),
    })
  }

  function closeQuestion() {
    const section = sections.at(-1)
    if (!current || !section) return
    const { answer, problem } = matchAnswer(current.answer ?? '', current.options)
    const question: Question = {
      id: newId(),
      prompt:
        tidy(current.prompt.join(' ')) ||
        (section.passage ? `Chọn đáp án cho chỗ trống (${current.number}).` : section.instruction),
      options: current.options,
      answer,
    }
    if (current.explanation) question.explanation = current.explanation
    const found = [
      current.options.length < 2 ? 'Không tách được các lựa chọn A, B, C, D.' : problem,
      current.image && 'Câu này có hình hoặc công thức trong file, app chưa hiện được.',
    ].filter(Boolean)
    if (found.length) notes[question.id] = found.join(' ')
    section.questions.push(question)
    current = null
  }

  /** Phần chữ thuộc câu đang đọc: câu hỏi, lựa chọn, hoặc cả đáp án nằm cùng dòng. */
  function readBody(draft: Draft, line: WordLine, from: number, next: string) {
    const inside = ANSWER_INSIDE.exec(line.text.slice(from))
    const to = inside ? from + inside.index : line.text.length
    const options = findOptions(line.text, from, to, draft.options.length, next)
    const before = slice(line, from, options[0]?.label ?? to)
    if (before) {
      if (draft.options.length) draft.options[draft.options.length - 1] += ` ${before}`
      else draft.prompt.push(before)
    }
    options.forEach((option, index) => draft.options.push(slice(line, option.start, options[index + 1]?.label ?? to)))
    if (inside) draft.answer = tidy(line.text.slice(to + inside[0].length))
  }

  lines.forEach((line, index) => {
    const { text } = line
    if (!text.trim()) {
      if (line.image) {
        if (current && current.answer === undefined) current.image = true
        else waiting.push(line)
      }
      afterBlank = true
      return
    }
    const next = lines.slice(index + 1).find((item) => item.text.trim())?.text ?? ''
    const wasBlank = afterBlank
    afterBlank = false

    const start = QUESTION.exec(text)
    if (start) {
      closeQuestion()
      const number = Number(start[1])
      const draft: Draft = { number, prompt: [], options: [], explanation: '', image: line.image }
      current = draft
      if (!sections.length || waiting.length) openSection()
      if (number !== lastNumber + 1 && number !== 1) {
        warnings.push(`Số câu nhảy từ ${lastNumber} sang ${number}. Kiểm tra xem file có thiếu câu không.`)
      }
      lastNumber = number
      readBody(draft, line, start[0].length, next)
      return
    }

    const draft = current as Draft | null
    if (!draft) {
      waiting.push(line)
      return
    }
    if (draft.answer === undefined) {
      const answer = ANSWER.exec(text)
      const outside = wasBlank && draft.options.length > 1 && !findOptions(text, 0, text.length, draft.options.length, next).length
      if (answer) draft.answer = tidy(text.slice(answer[0].length))
      else if (outside) waiting.push(line)
      else {
        if (line.image) draft.image = true
        readBody(draft, line, 0, next)
      }
      return
    }
    const explanation = EXPLANATION.exec(text)
    if (!draft.answer && /^\s*[A-H]\s*[.)]?\s*$/.test(text)) draft.answer = tidy(text)
    else if (explanation && !waiting.length) draft.explanation = tidy(text.slice(explanation[0].length))
    else waiting.push(line)
  })
  closeQuestion()
  ignored.push(...waiting.map((line) => tidy(line.text)).filter(Boolean))

  const plan: LessonPlan = { title, sections: sections.filter(({ questions }) => questions.length), audited: false }
  return { plan, notes, warnings, ignored }
}

/** Câu nhập từ Word chưa giao được vì thiếu lựa chọn hoặc đáp án. Không đòi dẫn chứng như câu AI soạn. */
export function importProblem(question: Question): string | null {
  return questionProblem(question, 'grammar')
}
