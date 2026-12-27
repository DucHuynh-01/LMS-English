import { Fragment } from 'react'

/** Hiện "c[a]t" thành chữ a gạch chân */
export function Marked({ text }: { text: string }) {
  return text.split(/\[([^\]]+)\]/).map((part, index) =>
    index % 2 ? <u key={index}>{part}</u> : <Fragment key={index}>{part}</Fragment>,
  )
}
