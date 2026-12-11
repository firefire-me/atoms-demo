function skipWhitespace(text: string, index: number): number {
  let cursor = index
  while (cursor < text.length && /\s/.test(text[cursor])) {
    cursor += 1
  }
  return cursor
}

function parseCompleteStringToken(
  text: string,
  start: number,
): { decoded: string; end: number } | null {
  let escaped = false

  for (let cursor = start + 1; cursor < text.length; cursor += 1) {
    const char = text[cursor]
    if (escaped) {
      escaped = false
      continue
    }
    if (char === '\\') {
      escaped = true
      continue
    }
    if (char === '"') {
      const raw = text.slice(start + 1, cursor)
      return {
        decoded: JSON.parse(`"${raw}"`) as string,
        end: cursor,
      }
    }
  }

  return null
}

function trimIncompleteEscape(raw: string): string {
  for (let cursor = 0; cursor < raw.length; cursor += 1) {
    if (raw[cursor] !== '\\') {
      continue
    }

    const escape = raw[cursor + 1]
    if (escape === undefined) {
      return raw.slice(0, cursor)
    }

    if (escape === 'u') {
      const hex = raw.slice(cursor + 2, cursor + 6)
      if (hex.length < 4 || !/^[0-9a-fA-F]{4}$/.test(hex)) {
        return raw.slice(0, cursor)
      }
      cursor += 5
    } else {
      cursor += 1
    }
  }

  return raw
}

function dropTrailingHighSurrogate(text: string): string {
  if (!text) {
    return text
  }

  const last = text.charCodeAt(text.length - 1)
  if (last >= 0xd800 && last <= 0xdbff) {
    return text.slice(0, -1)
  }

  return text
}

function findReplyValueStart(buffer: string): number | null {
  let depth = 0

  for (let cursor = 0; cursor < buffer.length; cursor += 1) {
    const char = buffer[cursor]

    if (char === '"') {
      const token = parseCompleteStringToken(buffer, cursor)
      if (!token) {
        return null
      }

      if (depth === 1) {
        const afterKey = skipWhitespace(buffer, token.end + 1)
        if (buffer[afterKey] === ':' && token.decoded === 'reply') {
          const valueStart = skipWhitespace(buffer, afterKey + 1)
          return buffer[valueStart] === '"' ? valueStart : null
        }
      }

      cursor = token.end
      continue
    }

    if (char === '{' || char === '[') {
      depth += 1
    } else if (char === '}' || char === ']') {
      depth -= 1
    }
  }

  return null
}

function extractReplyTextPrefix(buffer: string): string | null {
  const start = findReplyValueStart(buffer)
  if (start === null) {
    return null
  }

  let escaped = false
  for (let cursor = start + 1; cursor < buffer.length; cursor += 1) {
    const char = buffer[cursor]
    if (escaped) {
      escaped = false
      continue
    }
    if (char === '\\') {
      escaped = true
      continue
    }
    if (char === '"') {
      const raw = buffer.slice(start + 1, cursor)
      return JSON.parse(`"${raw}"`) as string
    }
  }

  const rawPrefix = trimIncompleteEscape(buffer.slice(start + 1))
  if (!rawPrefix) {
    return ''
  }

  try {
    return dropTrailingHighSurrogate(
      JSON.parse(`"${rawPrefix}"`) as string,
    )
  } catch {
    return null
  }
}

export class ReplyStreamExtractor {
  private buffer = ''
  private emitted = ''

  push(chunk: string): string {
    this.buffer += chunk

    const replyPrefix = extractReplyTextPrefix(this.buffer)
    if (replyPrefix === null || replyPrefix.length <= this.emitted.length) {
      return ''
    }

    if (!replyPrefix.startsWith(this.emitted)) {
      return ''
    }

    const delta = replyPrefix.slice(this.emitted.length)
    this.emitted = replyPrefix
    return delta
  }
}
