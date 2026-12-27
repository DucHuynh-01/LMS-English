import type { Auth } from 'firebase/auth'
import { useState } from 'react'
import { fetchAudio, playAudio, speakDevice, ttsHash, unlockAudio } from '../lib/tts'
import type { VoiceChoice } from '../lib/types'
import { secondaryButton } from './ui'

/** Có file AI thì phát file, không có thì dùng giọng máy. */
export function ListenButton({ auth, text, voice = 'Kore' }: { auth: Auth; text: string; voice?: VoiceChoice }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function listen() {
    unlockAudio()
    setBusy(true)
    const audio = voice === 'device' ? null : await fetchAudio(auth, await ttsHash(text, voice))
    setBusy(false)
    if (audio) {
      setNote('Giọng AI')
      await playAudio(audio).catch(() => setNote('Không phát được file này.'))
    } else {
      setNote(speakDevice(text) ? 'Giọng máy' : 'Máy này không đọc được. Hãy mở bằng Chrome hoặc Safari.')
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => void listen()} disabled={busy} className={secondaryButton}>
        {busy ? 'Đang tải…' : '▶ Nghe'}
      </button>
      {note && (
        <span role="status" className="text-sm text-stone-600">
          {note}
        </span>
      )}
    </span>
  )
}
