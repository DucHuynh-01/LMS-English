/**
 * Quy tắc chống gian lận của chế độ kiểm tra.
 * Chỉ dựa vào việc trang bị ẨN (visibilitychange). Không dùng blur/focus: bấm loa, chỉnh âm lượng,
 * hộp xin quyền mic hay bàn phím điện thoại đều làm mất tiêu điểm nên sẽ bắt nhầm.
 */
import { MAX_LEAVES } from './scoring'
import type { Attempt, SubmitReason } from './types'

/** Ẩn ngắn hơn chừng này thì bỏ qua */
export const HIDDEN_MS = 3_000
/** Mở lại trong khoảng này thì được làm tiếp */
export const RELOAD_WINDOW_MS = 90_000
export const MAX_RELOADS = 5

/** Trạng thái lượt làm, lưu trong máy để còn nguyên khi trang bị đóng đột ngột */
export interface RunState {
  startedAt: number
  hiddenAt?: number
  hiddenCount: number
  reloads: number
  leftAt?: number
  /** Lần cuối trang còn hiện trước mắt em */
  seenAt: number
  /** Đã quyết định phải nộp; mạng lỗi thì lần mở sau nộp tiếp */
  must?: SubmitReason
  answers: Record<string, string>
}

export type Outcome = 'none' | 'warn' | 'submit'

/** Trang vừa hiện lại: đã ẩn đủ lâu thì tính là một lần rời trang. */
export function afterHidden(state: RunState, now: number): { state: RunState; outcome: Outcome } {
  const { hiddenAt } = state
  const next: RunState = { ...state, hiddenAt: undefined, seenAt: now }
  if (!hiddenAt || now - hiddenAt < HIDDEN_MS) return { state: next, outcome: 'none' }
  next.hiddenCount++
  next.leftAt = hiddenAt
  if (next.hiddenCount < MAX_LEAVES) return { state: next, outcome: 'warn' }
  next.must = 'leftPage'
  return { state: next, outcome: 'submit' }
}

/** Trang vừa được mở lại khi bài còn dở (tải lại, hoặc đóng rồi mở lại). */
export function afterReload(state: RunState, now: number): { state: RunState; outcome: Outcome } {
  if (state.must) return { state, outcome: 'submit' }
  if (state.hiddenCount >= MAX_LEAVES) return { state: { ...state, must: 'leftPage' }, outcome: 'submit' }
  const lastSeen = Math.max(state.seenAt, state.leftAt ?? 0, state.startedAt)
  const reloads = state.reloads + 1
  if (now - lastSeen > RELOAD_WINDOW_MS || reloads > MAX_RELOADS) {
    return { state: { ...state, must: 'closed' }, outcome: 'submit' }
  }
  // Điện thoại có thể tắt trang trong lúc bị ẩn: vẫn tính là một lần rời trang.
  return afterHidden({ ...state, reloads }, now)
}

/** Trang sắp đóng hoặc tải lại. Đang xem mà bấm tải lại thì khoảng ẩn ngắn đi kèm không phải là rời trang. */
export function beforeUnload(state: RunState, now: number): RunState {
  if (state.hiddenAt && now - state.hiddenAt > 1000) return state
  return { ...state, hiddenAt: undefined, leftAt: now, seenAt: now }
}

const storageKey = (uid: string, assignmentId: string) => `run:${uid}:${assignmentId}`

/** Ghép trạng thái trong máy với lượt làm trong Database. Khác lượt (được làm lại) thì bỏ bản trong máy. */
export function loadRun(uid: string, assignmentId: string, attempt: Attempt & { startedAt: number }): RunState {
  const { startedAt } = attempt
  let local: RunState | null = null
  try {
    local = JSON.parse(localStorage.getItem(storageKey(uid, assignmentId)) ?? 'null') as RunState | null
  } catch {
    // Trình duyệt chặn lưu: dùng bản trong Database.
  }
  if (local?.startedAt !== startedAt) local = null
  return {
    startedAt,
    hiddenAt: local ? local.hiddenAt : attempt.hiddenAt,
    hiddenCount: Math.max(local?.hiddenCount ?? 0, attempt.hiddenCount ?? 0),
    reloads: Math.max(local?.reloads ?? 0, attempt.reloads ?? 0),
    leftAt: local?.leftAt ?? attempt.leftAt,
    seenAt: local?.seenAt ?? attempt.leftAt ?? startedAt,
    must: local?.must,
    answers: { ...attempt.answers, ...local?.answers },
  }
}

export function storeRun(uid: string, assignmentId: string, state: RunState): void {
  try {
    localStorage.setItem(storageKey(uid, assignmentId), JSON.stringify(state))
  } catch {
    // Bỏ qua, vẫn còn bản trong Database.
  }
}

export function clearRun(uid: string, assignmentId: string): void {
  try {
    localStorage.removeItem(storageKey(uid, assignmentId))
  } catch {
    // Không sao: lượt mới có startedAt khác nên bản cũ không được dùng.
  }
}
