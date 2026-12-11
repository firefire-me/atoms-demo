"use client";

import { FileCode2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { FileAsset, SnapshotDTO } from "@/types/contracts";

const preferredOrder = ["index.html", "style.css", "app.js"];

type CodeViewProps = {
  snapshot: SnapshotDTO | null;
};

function sortFiles(files: FileAsset[]) {
  return [...files].sort((a, b) => {
    const aIndex = preferredOrder.indexOf(a.path);
    const bIndex = preferredOrder.indexOf(b.path);

    if (aIndex !== -1 || bIndex !== -1) {
      return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
    }

    return a.path.localeCompare(b.path);
  });
}

export function CodeView({ snapshot }: CodeViewProps) {
  const files = useMemo(() => sortFiles(snapshot?.files ?? []), [snapshot]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const activeFile = files.find((file) => file.path === activePath) ?? files[0] ?? null;

  if (!snapshot || !activeFile) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm leading-6 text-zinc-400">
        暂无代码文件。生成首个版本后，可以在这里查看 index.html、style.css 与 app.js。
      </div>
    );
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-[13rem_1fr]">
      <aside className="min-h-0 border-r border-zinc-800 bg-zinc-950/80 p-3">
        <p className="mb-3 text-xs font-medium text-zinc-500">文件树</p>
        <div className="space-y-2">
          {files.map((file) => {
            const active = file.path === activeFile.path;
            return (
              <button
                key={file.path}
                type="button"
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                  active
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
                onClick={() => setActivePath(file.path)}
              >
                <FileCode2 className="size-4" aria-hidden="true" />
                {file.path}
              </button>
            );
          })}
        </div>
      </aside>

      <main className="min-h-0 overflow-auto bg-[#0d0d0d] code-scrollbar">
        <div className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/95 px-4 py-3 text-sm text-zinc-300">
          {activeFile.path}
        </div>
        <pre className="min-h-full p-5 font-mono text-sm leading-6 text-zinc-200">
          <code className="whitespace-pre-wrap break-words">{activeFile.content}</code>
        </pre>
      </main>
    </div>
  );
}
