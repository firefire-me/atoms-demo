import type { SseCodeEvent } from '@/types/contracts'
import { assertSafePath } from '../sandbox/compose'

type FileProgress = { path?: string; content: string; emitted: number; announced: boolean }
type Frame = {
  kind: 'object' | 'array'
  role: 'root' | 'files' | 'file' | 'other'
  key: string | null
  expectsKey: boolean
  file?: FileProgress
}
type StringToken = {
  frame?: Frame
  isKey: boolean
  field: string | null
  value: string
  escaped: boolean
  unicode: string | null
}

/** Incremental JSON string lexer: each incoming character is visited once. */
export class FileStreamExtractor {
  private stack: Frame[] = []
  private token: StringToken | null = null
  private events: SseCodeEvent[] = []

  push(chunk: string): SseCodeEvent[] {
    this.events = []
    for (const character of chunk) {
      if (this.token) {
        this.readString(character)
        continue
      }
      const parent = this.stack.at(-1)
      if (character === '"') {
        const isKey = parent?.kind === 'object' && parent.expectsKey
        this.token = {
          frame: parent, isKey: Boolean(isKey), field: parent?.key ?? null,
          value: '', escaped: false, unicode: null,
        }
        if (!isKey && parent?.file && parent.key === 'content') {
          parent.file.content = ''
        }
      } else if (character === '{' || character === '[') {
        const kind = character === '{' ? 'object' : 'array'
        const role = this.stack.length === 0 && kind === 'object' ? 'root'
          : parent?.role === 'root' && parent.key === 'files' && kind === 'array' ? 'files'
          : parent?.role === 'files' && kind === 'object' ? 'file' : 'other'
        this.stack.push({
          kind, role, key: null, expectsKey: kind === 'object',
          ...(role === 'file' ? { file: {content: '', emitted: 0, announced: false} } : {}),
        })
      } else if (character === '}' || character === ']') {
        const frame = this.stack.pop()
        if (frame?.file) this.flush(frame.file)
      } else if (character === ':' && parent?.kind === 'object') {
        parent.expectsKey = false
      } else if (character === ',' && parent?.kind === 'object') {
        parent.key = null
        parent.expectsKey = true
      }
    }
    for (const frame of this.stack) {
      if (frame.file) this.flush(frame.file)
    }
    return this.events
  }

  private append(text: string) {
    const token = this.token!
    token.value += text
    if (!token.isKey && token.field === 'content' && token.frame?.file) {
      token.frame.file.content += text
    }
  }

  private readString(character: string) {
    const token = this.token!
    if (token.unicode !== null) {
      token.unicode += character
      if (token.unicode.length === 4) {
        if (/^[\da-f]{4}$/i.test(token.unicode)) {
          this.append(String.fromCharCode(parseInt(token.unicode, 16)))
        }
        token.unicode = null
      }
    } else if (token.escaped) {
      token.escaped = false
      if (character === 'u') token.unicode = ''
      else {
        const escapes: Record<string, string> = {
          '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t',
        }
        this.append(escapes[character] ?? character)
      }
    } else if (character === '\\') {
      token.escaped = true
    } else if (character === '"') {
      if (token.isKey && token.frame) token.frame.key = token.value
      else if (token.frame?.file) {
        if (token.field === 'path') token.frame.file.path = token.value
        this.flush(token.frame.file)
      }
      this.token = null
    } else this.append(character)
  }

  private flush(file: FileProgress) {
    if (!file.path) return
    try { assertSafePath(file.path) } catch { return }
    let end = file.content.length
    const last = file.content.charCodeAt(end - 1)
    if (last >= 0xd800 && last <= 0xdbff) end -= 1
    if (!file.announced || end > file.emitted) {
      this.events.push({ path: file.path, text: file.content.slice(file.emitted, end) })
      file.emitted = end
      file.announced = true
    }
  }
}
