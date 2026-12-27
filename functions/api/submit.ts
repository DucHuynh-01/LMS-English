/**
 * Nhận bài và chấm. Học sinh không đọc được đáp án và khoá AI, nên máy chủ đọc bằng service-account
 * rồi tự ghi điểm; luật Database không cho học sinh ghi vào `submissions`.
 */
import { flatSections, normalizeSection } from '../../src/lib/lesson'
import { DUE_GRACE_MS, MAX_LEAVES, matchesAnswer, submissionId, summarize } from '../../src/lib/scoring'
import type {
  AiConfig,
  Assignment,
  Attempt,
  Question,
  ResultItem,
  Section,
  Submission,
  SubmitReason,
  SubmitRequest,
  SubmitResponse,
} from '../../src/lib/types'
import { getCaller, type Env } from '../_lib/auth'
import { DATABASE_SCOPE, getAccessToken, parseServiceAccount } from '../_lib/google'
import { gradeWritten, writtenAnswer } from '../_lib/grade'

const MAX_ANSWER = 500
const ID = /^[\w-]{1,128}$/
const REASONS: SubmitReason[] = ['student', 'leftPage', 'closed', 'deadline']

function reply(body: SubmitResponse, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function fail(error: string, status: number): Response {
  return reply({ ok: false, error }, status)
}

/** Đọc/ghi Realtime Database với quyền quản trị */
interface AdminDb {
  get: <T>(path: string) => Promise<T | null>
  update: (changes: Record<string, unknown>) => Promise<void>
}

async function openAdminDb(env: Env): Promise<AdminDb | string> {
  const account = env.FIREBASE_SERVICE_ACCOUNT ? parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT) : null
  if (!account) return 'Máy chủ chưa có khoá service-account nên chưa chấm được. Hãy báo giáo viên.'
  const token = await getAccessToken(account, DATABASE_SCOPE)
  if (!token) return 'Google không nhận khoá service-account. Hãy báo giáo viên.'

  const base = env.FIREBASE_DATABASE_URL.replace(/\/$/, '')
  const request = async (path: string, init?: RequestInit) => {
    const response = await fetch(`${base}/${path}.json`, { ...init, headers: { Authorization: `Bearer ${token}` } })
    if (!response.ok) throw new Error(`Database lỗi ${response.status}`)
    return response.json()
  }
  return {
    get: async <T>(path: string) => (await request(path)) as T | null,
    update: async (changes) => {
      await request('', { method: 'PATCH', body: JSON.stringify(changes) })
    },
  }
}

interface Entry {
  section: Section
  question: Question
}

/** Các câu trong bản của học sinh, ghép với đáp án của giáo viên. */
function questionsWithKeys(assignment: Assignment, keys: { sections?: unknown }): Entry[] {
  const sections = (value: unknown) => flatSections(Object.values((value ?? {}) as object).map(normalizeSection))
  const answers = new Map(sections(keys.sections).flatMap((section) => section.questions.map((q) => [q.id, q] as const)))
  return sections(assignment.sections).flatMap((section) =>
    section.questions.flatMap((question) => {
      const key = answers.get(question.id)
      return key ? [{ section, question: key }] : []
    }),
  )
}

/** Chấm các câu viết còn chờ bằng AI. Trả `false` nếu AI không chấm được câu nào. */
async function markWritten(env: Env, db: AdminDb, entries: Entry[], items: ResultItem[]): Promise<boolean> {
  const waiting = items.filter((item) => item.pending)
  if (!waiting.length) return true
  const byId = new Map(entries.map((entry) => [entry.question.id, entry]))
  const answers = waiting.flatMap((item) => {
    const entry = byId.get(item.id)
    return entry ? [writtenAnswer(entry.question, entry.section.instruction, item.given)] : []
  })

  const config = (await db.get<AiConfig>('config/ai')) ?? {}
  const marks = await gradeWritten(config, env.GEMINI_MODEL, answers, (value) =>
    db.update({ 'config/ai/exhausted': value }),
  )
  if (!marks?.size) return false
  for (const item of waiting) {
    const mark = marks.get(item.id)
    if (!mark) continue
    item.correct = mark.correct
    if (mark.comment) item.comment = mark.comment
    delete item.pending
  }
  return true
}

async function submit(
  env: Env,
  db: AdminDb,
  uid: string,
  body: Extract<SubmitRequest, { action: 'submit' }>,
): Promise<Response> {
  const { assignmentId } = body
  const id = submissionId(assignmentId, uid)
  const [assignment, keys, attempt, existing, classId] = await Promise.all([
    db.get<Assignment>(`assignments/${assignmentId}`),
    db.get<{ sections?: unknown }>(`assignment_keys/${assignmentId}`),
    db.get<Attempt>(`attempts/${assignmentId}/${uid}`),
    db.get<Submission>(`submissions/${id}`),
    db.get<string>(`users/${uid}/classId`),
  ])
  if (!assignment || assignment.classId !== classId || (assignment.targetStudentIds && !assignment.targetStudentIds[uid])) {
    return fail('Bài này không giao cho em.', 404)
  }
  // Bấm nộp hai lần, hoặc mạng rớt lúc nhận kết quả: trả lại đúng bài đã nộp.
  if (existing) return reply({ ok: true, submission: existing })
  if (!keys) return fail('Bài này thiếu đáp án. Hãy báo giáo viên.', 500)
  if (!attempt?.startedAt) return fail('Em chưa bắt đầu làm bài này.', 409)
  if (assignment.dueAt && Date.now() > assignment.dueAt + DUE_GRACE_MS && !attempt.removedZero) {
    return fail('Bài đã quá hạn nộp.', 409)
  }

  const given: Record<string, unknown> = { ...attempt.answers, ...body.answers }
  const entries = questionsWithKeys(assignment, keys)
  const items = entries.map(({ section, question }): ResultItem => {
    const value = given[question.id]
    const answer = typeof value === 'string' ? value.slice(0, MAX_ANSWER).trim() : ''
    const correct = matchesAnswer(question, section.skill, answer)
    const item: ResultItem = { id: question.id, correct, given: answer, expected: question.answer }
    if (question.explanation) item.explanation = question.explanation
    if (section.skill === 'writing' && !correct && answer) item.pending = true
    return item
  })
  await markWritten(env, db, entries, items)

  const submission: Submission = {
    assignmentId,
    studentId: uid,
    submittedAt: Date.now(),
    reason: body.reason,
    ...(body.reason === 'leftPage' ? { leftPage: true } : {}),
    // Lệnh nộp có thể tới trước lần ghi `hiddenCount` cuối cùng.
    hiddenCount: Math.max(attempt.hiddenCount ?? 0, body.reason === 'leftPage' ? MAX_LEAVES : 0),
    ...summarize(items),
    items,
  }
  await db.update({ [`submissions/${id}`]: submission })
  return reply({ ok: true, submission })
}

async function regrade(
  env: Env,
  db: AdminDb,
  { assignmentId, studentId }: Extract<SubmitRequest, { action: 'regrade' }>,
): Promise<Response> {
  const id = submissionId(assignmentId, studentId)
  const [assignment, keys, submission] = await Promise.all([
    db.get<Assignment>(`assignments/${assignmentId}`),
    db.get<{ sections?: unknown }>(`assignment_keys/${assignmentId}`),
    db.get<Submission>(`submissions/${id}`),
  ])
  if (!assignment || !keys || !submission) return fail('Không tìm thấy bài nộp.', 404)

  const items = Object.values(submission.items ?? [])
  if (!(await markWritten(env, db, questionsWithKeys(assignment, keys), items))) {
    return fail('AI chưa chấm được. Kiểm tra khoá AI trong Cài đặt, hoặc thử lại sau.', 503)
  }
  const updated: Submission = { ...submission, ...summarize(items), items }
  await db.update({ [`submissions/${id}`]: updated })
  return reply({ ok: true, submission: updated })
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const caller = await getCaller(request, env)
  if (!caller) return fail('Bạn cần đăng nhập lại.', 401)

  const body = await request.json<Partial<SubmitRequest> | null>().catch(() => null)
  if (!body || typeof body.assignmentId !== 'string' || !ID.test(body.assignmentId)) {
    return fail('Yêu cầu không hợp lệ.', 400)
  }
  const { assignmentId } = body

  if (body.action === 'submit') {
    const { reason, answers } = body
    if (caller.role !== 'student') return fail('Chỉ học sinh nộp bài.', 403)
    if (!reason || !REASONS.includes(reason) || !answers || typeof answers !== 'object') {
      return fail('Yêu cầu không hợp lệ.', 400)
    }
    const db = await openAdminDb(env)
    if (typeof db === 'string') return fail(db, 500)
    return submit(env, db, caller.uid, { action: 'submit', assignmentId, answers, reason })
  }

  if (body.action === 'regrade') {
    const { studentId } = body
    if (caller.role !== 'teacher') return fail('Chỉ giáo viên được dùng.', 403)
    if (typeof studentId !== 'string' || !ID.test(studentId)) return fail('Yêu cầu không hợp lệ.', 400)
    const db = await openAdminDb(env)
    if (typeof db === 'string') return fail(db, 500)
    return regrade(env, db, { action: 'regrade', assignmentId, studentId })
  }

  return fail('Yêu cầu không hợp lệ.', 400)
}
