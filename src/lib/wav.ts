/** Đổi âm thanh Gemini trả về thành WAV 16 kHz đã chuẩn hoá âm lượng. */

const OUTPUT_RATE = 16_000
const TARGET_PEAK = 0.9
const MAX_GAIN = 8

export function base64ToBytes(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

/** Nhận cả WAV có phần đầu RIFF lẫn PCM 16-bit trần. */
export function readPcm(bytes: Uint8Array, mime: string): { samples: Float32Array; rate: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
  let rate = Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24_000)
  let start = 0
  let length = bytes.byteLength

  if (bytes.byteLength > 12 && tag(0) === 'RIFF') {
    for (let at = 12; at + 8 <= bytes.byteLength; ) {
      const size = view.getUint32(at + 4, true)
      if (tag(at) === 'fmt ') rate = view.getUint32(at + 12, true)
      if (tag(at) === 'data') {
        start = at + 8
        length = Math.min(size, bytes.byteLength - start)
        break
      }
      at += 8 + size + (size % 2)
    }
  }

  const samples = new Float32Array(Math.floor(length / 2))
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(start + i * 2, true) / 32768
  return { samples, rate }
}

/** Hạ tần số lấy mẫu bằng bộ lọc sinc có cửa sổ, để không bị méo tiếng "s". */
export function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input
  const ratio = from / to
  const cutoff = Math.min(1, to / from)
  const half = 12
  const output = new Float32Array(Math.floor(input.length / ratio))
  for (let i = 0; i < output.length; i++) {
    const center = i * ratio
    let sum = 0
    let weight = 0
    for (let j = Math.ceil(center - half); j <= center + half; j++) {
      if (j < 0 || j >= input.length) continue
      const x = (j - center) * cutoff
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)
      const window = 0.5 + 0.5 * Math.cos((Math.PI * (j - center)) / (half + 1))
      const w = sinc * window
      sum += (input[j] ?? 0) * w
      weight += w
    }
    output[i] = weight ? sum / weight : 0
  }
  return output
}

export function normalize(samples: Float32Array): Float32Array {
  let peak = 0
  for (const value of samples) peak = Math.max(peak, Math.abs(value))
  const gain = peak ? Math.min(TARGET_PEAK / peak, MAX_GAIN) : 1
  return samples.map((value) => value * gain)
}

/** WAV một kênh, 16-bit */
export function encodeWav(samples: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const write = (at: number, text: string) => [...text].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)))
  write(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  write(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  write(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((value, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, value)) * 32767, true))
  return bytes
}

export function toWav16k(bytes: Uint8Array, mime: string): Uint8Array<ArrayBuffer> {
  const { samples, rate } = readPcm(bytes, mime)
  return encodeWav(normalize(resample(samples, rate, OUTPUT_RATE)), OUTPUT_RATE)
}
