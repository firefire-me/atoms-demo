"use client";

import { Plus, Trash2 } from "lucide-react";
import type { FormEvent } from "react";
import { useState } from "react";
import type { ProjectDTO } from "@/types/contracts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

type ProjectSidebarProps = {
  projects: ProjectDTO[];
  currentProjectId: string | null;
  isLoading: boolean;
  isStreaming: boolean;
  error: string | null;
  onSelect: (projectId: string) => void;
  onCreate: (name: string) => Promise<void>;
  onDelete: (projectId: string) => Promise<void>;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function ProjectSidebar({
  projects,
  currentProjectId,
  isLoading,
  isStreaming,
  error,
  onSelect,
  onCreate,
  onDelete,
}: ProjectSidebarProps) {
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }

    setPending(true);
    try {
      await onCreate(trimmed);
      setName("");
    } finally {
      setPending(false);
    }
  }

  async function handleDelete(project: ProjectDTO) {
    if (isStreaming) {
      return;
    }

    const confirmed = window.confirm(`确认删除「${project.name}」吗？此操作不可撤销。`);
    if (!confirmed) {
      return;
    }

    setDeletingId(project.id);
    try {
      await onDelete(project.id);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <aside className="flex h-full min-h-0 w-72 shrink-0 flex-col border-r border-zinc-800 bg-zinc-950/75">
      <div className="border-b border-zinc-800 p-4">
        <p className="text-xs text-zinc-500">项目列表</p>
        <h1 className="mt-1 text-xl font-semibold text-zinc-50">原子工坊</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">用对话生成、预览并回滚应用原型。</p>
      </div>

      <form onSubmit={handleCreate} className="border-b border-zinc-800 p-4">
        <label className="mb-2 block text-sm font-medium text-zinc-200" htmlFor="new-project-name">
          新建项目
        </label>
        <div className="flex gap-2">
          <Input
            id="new-project-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="输入项目名称"
            disabled={pending}
          />
          <Button type="submit" variant="primary" className="px-3" disabled={pending || !name.trim()}>
            <Plus className="size-4" aria-hidden="true" />
            新建
          </Button>
        </div>
      </form>

      {error ? (
        <div className="mx-4 mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100">
          {error}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {isLoading ? (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-sm text-zinc-400">
            正在加载项目……
          </div>
        ) : null}

        {!isLoading && projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-900/40 p-4 text-sm leading-6 text-zinc-400">
            还没有项目。输入一个名称创建项目，然后从示例提示词开始生成第一个原型。
          </div>
        ) : null}

        <div className="space-y-2">
          {projects.map((project) => {
            const active = project.id === currentProjectId;
            return (
              <div
                key={project.id}
                className={`group rounded-2xl border p-3 transition-colors ${
                  active
                    ? "border-zinc-400 bg-zinc-100 text-zinc-950"
                    : "border-zinc-800 bg-zinc-900/60 text-zinc-100 hover:border-zinc-600 hover:bg-zinc-900"
                }`}
              >
                <button type="button" className="w-full text-left" onClick={() => onSelect(project.id)}>
                  <span className="block truncate text-sm font-semibold">{project.name}</span>
                  <span className={`mt-1 block text-xs ${active ? "text-zinc-600" : "text-zinc-500"}`}>
                    更新于 {formatDate(project.updatedAt)}
                  </span>
                </button>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className={`truncate text-xs ${active ? "text-zinc-600" : "text-zinc-500"}`}>
                    {project.currentSnapshotId ? "已有预览版本" : "等待生成"}
                  </span>
                  <button
                    type="button"
                    className={`rounded-lg p-1.5 transition-colors ${
                      active
                        ? "text-zinc-600 hover:bg-zinc-300 hover:text-zinc-950"
                        : "text-zinc-500 hover:bg-red-500/10 hover:text-red-200"
                    }`}
                    aria-label={`删除项目 ${project.name}`}
                    title={isStreaming ? "生成中暂不可删除" : `删除项目 ${project.name}`}
                    disabled={isStreaming || deletingId === project.id}
                    onClick={() => void handleDelete(project)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
