import type { AgentGeneration, FileAsset } from '@/types/contracts'
import { assertSafeFiles } from '@/lib/sandbox/compose'

function extractJsonCandidate(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) {
    return fenced[1].trim()
  }

  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    return raw.slice(start, end + 1).trim()
  }

  return raw.trim()
}

function removeTrailingCommas(json: string): string {
  return json.replace(/,\s*([}\]])/g, '$1')
}

function ensureFileAssets(value: unknown): FileAsset[] {
  if (!Array.isArray(value)) {
    throw new Error('生成结果 files 必须是数组')
  }

  const files = value.map((file) => {
    if (
      !file ||
      typeof file !== 'object' ||
      typeof (file as { path?: unknown }).path !== 'string' ||
      typeof (file as { content?: unknown }).content !== 'string'
    ) {
      throw new Error('生成结果 files 中存在非法文件对象')
    }

    return {
      path: (file as { path: string }).path,
      content: (file as { content: string }).content,
    }
  })

  assertSafeFiles(files)
  return files
}

export function parseFileAssetsJson(raw: string): FileAsset[] {
  const parsed: unknown = JSON.parse(raw)
  return ensureFileAssets(parsed)
}

export function parseAgentGeneration(raw: string): AgentGeneration {
  const candidate = extractJsonCandidate(raw)
  let parsed: unknown

  try {
    parsed = JSON.parse(candidate)
  } catch (firstError) {
    try {
      parsed = JSON.parse(removeTrailingCommas(candidate))
    } catch {
      throw firstError
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('生成结果必须是 JSON 对象')
  }

  const record = parsed as {
    reply?: unknown
    mode?: unknown
    files?: unknown
  }

  if (typeof record.reply !== 'string' || !record.reply.trim()) {
    throw new Error('生成结果 reply 必须是非空字符串')
  }

  if (record.mode !== 'full' && record.mode !== 'patch') {
    throw new Error('生成结果 mode 必须是 full 或 patch')
  }

  return {
    reply: record.reply,
    mode: record.mode,
    files: ensureFileAssets(record.files),
  }
}
