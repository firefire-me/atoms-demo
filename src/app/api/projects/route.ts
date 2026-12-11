import { prisma } from '@/lib/db'
import type { CreateProjectRequest, ProjectDTO } from '@/types/contracts'

function toProjectDTO(project: {
  id: string
  name: string
  description: string | null
  currentSnapshotId: string | null
  createdAt: Date
  updatedAt: Date
}): ProjectDTO {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    currentSnapshotId: project.currentSnapshotId,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  }
}

export async function GET() {
  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: 'desc' },
  })

  return Response.json(projects.map(toProjectDTO))
}

export async function POST(request: Request) {
  let body: Partial<CreateProjectRequest>

  try {
    body = (await request.json()) as Partial<CreateProjectRequest>
  } catch {
    return Response.json({ message: '请求体必须是 JSON' }, { status: 400 })
  }

  const name = body.name?.trim()
  if (!name) {
    return Response.json({ message: 'name 必填' }, { status: 400 })
  }

  const project = await prisma.project.create({
    data: {
      name,
      description: body.description?.trim() || null,
    },
  })

  return Response.json(toProjectDTO(project), { status: 201 })
}
