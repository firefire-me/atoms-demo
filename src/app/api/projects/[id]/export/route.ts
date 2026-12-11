import JSZip from 'jszip'
import { prisma } from '@/lib/db'
import { parseFileAssetsJson } from '@/lib/agent/parser'
import { composeSrcDoc } from '@/lib/sandbox/compose'

type ParamsContext = { params: Promise<{ id: string }> }

function downloadName(name: string, ext: 'html' | 'zip'): string {
  const safe = name.trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-|-$/g, '')
  return `${safe || 'atoms-project'}.${ext}`
}

export async function GET(request: Request, ctx: ParamsContext) {
  const { id } = await ctx.params
  const format = new URL(request.url).searchParams.get('format') ?? 'html'

  if (format !== 'html' && format !== 'zip') {
    return Response.json({ message: 'format 只能是 html 或 zip' }, { status: 400 })
  }

  const project = await prisma.project.findUnique({
    where: { id },
    select: {
      name: true,
      currentSnapshotId: true,
    },
  })

  if (!project) {
    return Response.json({ message: '项目不存在' }, { status: 404 })
  }

  const snapshot = project.currentSnapshotId
    ? await prisma.snapshot.findFirst({
        where: { id: project.currentSnapshotId, projectId: id },
        select: { files: true },
      })
    : await prisma.snapshot.findFirst({
        where: { projectId: id },
        orderBy: { version: 'desc' },
        select: { files: true },
      })

  if (!snapshot) {
    return Response.json({ message: '项目暂无可导出的快照' }, { status: 404 })
  }

  const files = parseFileAssetsJson(snapshot.files)

  if (format === 'html') {
    const html = composeSrcDoc(files)
    return new Response(html, {
      headers: {
        'Content-Disposition': `attachment; filename="${downloadName(
          project.name,
          'html',
        )}"`,
        'Content-Length': String(new TextEncoder().encode(html).byteLength),
        'Content-Type': 'text/html; charset=utf-8',
      },
    })
  }

  const zip = new JSZip()
  for (const file of files) {
    zip.file(file.path, file.content)
  }
  const bytes = await zip.generateAsync({ type: 'uint8array' })
  const body = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer

  return new Response(body, {
    headers: {
      'Content-Disposition': `attachment; filename="${downloadName(
        project.name,
        'zip',
      )}"`,
      'Content-Length': String(bytes.byteLength),
      'Content-Type': 'application/zip',
    },
  })
}
