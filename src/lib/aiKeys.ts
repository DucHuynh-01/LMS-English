import { onValue, push, ref, update, type Database } from 'firebase/database'
import { useEffect, useState } from 'react'
import { withTimeout } from './retry'
import type { AiConfig, BackupKey } from './types'

/** Theo dõi `config/ai`. `null` khi đang tải. */
export function useAiConfig(db: Database): { config: AiConfig | null; failed: boolean } {
  const [config, setConfig] = useState<AiConfig | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(
    () =>
      onValue(
        ref(db, 'config/ai'),
        (snapshot) => setConfig((snapshot.val() as AiConfig | null) ?? {}),
        () => setFailed(true),
      ),
    [db],
  )

  return { config, failed }
}

/** Đổi khoá thì xoá luôn dấu hết lượt, vì khoá mới có thể thuộc project khác. */
async function save(db: Database, changes: Record<string, unknown>): Promise<string | null> {
  try {
    await withTimeout(update(ref(db, 'config/ai'), { ...changes, exhausted: null }), 10_000)
    return null
  } catch {
    return 'Chưa lưu được. Kiểm tra mạng và đã Publish luật Database mới chưa.'
  }
}

export function addKey(db: Database, config: AiConfig, key: string, otherProject: boolean): Promise<string | null> {
  if (!config.key) return save(db, { key })
  const id = push(ref(db, 'config/ai/keys')).key
  const backup: BackupKey = { key, otherProject, addedAt: Date.now() }
  return save(db, { [`keys/${id}`]: backup })
}

/** `id` trống là khoá chính */
export function removeKey(db: Database, id?: string): Promise<string | null> {
  return save(db, id ? { [`keys/${id}`]: null } : { key: null })
}
