import { useState } from 'react'
import { secondaryButton } from './ui'

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState('')

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('Đã chép')
    } catch {
      setState('Không chép được, hãy bôi đen rồi chép tay')
    }
  }

  return (
    <button type="button" onClick={() => void copy()} className={secondaryButton}>
      {state || label}
    </button>
  )
}
