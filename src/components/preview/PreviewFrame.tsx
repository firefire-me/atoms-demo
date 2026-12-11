"use client";

import { Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { SnapshotDTO } from "@/types/contracts";
import { composeSrcDoc } from "@/lib/sandbox/compose";
import { Button } from "@/components/ui/Button";

type PreviewFrameProps = {
  snapshot: SnapshotDTO | null;
  projectId: string | null;
};

export function PreviewFrame({ snapshot, projectId }: PreviewFrameProps) {
  const [srcDoc, setSrcDoc] = useState("");
  const [composeError, setComposeError] = useState<string | null>(null);

  useEffect(() => {
    if (!snapshot) {
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        setSrcDoc(composeSrcDoc(snapshot.files));
        setComposeError(null);
      } catch (error) {
        setSrcDoc("");
        setComposeError(error instanceof Error ? error.message : "预览文件无法渲染");
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [snapshot]);

  const canExport = Boolean(projectId && snapshot);

  const title = useMemo(() => {
    if (!snapshot) {
      return "沙箱预览";
    }

    return `沙箱预览 · v${snapshot.version}`;
  }, [snapshot]);

  function exportFile(format: "html" | "zip") {
    if (!projectId) {
      return;
    }

    window.open(
      `/api/projects/${encodeURIComponent(projectId)}/export?format=${format}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800 p-3">
        <div>
          <p className="text-sm font-semibold text-zinc-100">{title}</p>
          <p className="text-xs text-zinc-500">预览运行在受限 iframe 中，不共享同源权限。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={!canExport} onClick={() => exportFile("html")}>
            <Download className="size-4" aria-hidden="true" />
            导出 HTML
          </Button>
          <Button size="sm" variant="secondary" disabled={!canExport} onClick={() => exportFile("zip")}>
            <Download className="size-4" aria-hidden="true" />
            导出 ZIP
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 bg-zinc-950 p-3">
        {!snapshot ? (
          <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm leading-6 text-zinc-400">
            当前项目还没有快照。发送需求后，这里会展示生成结果。
          </div>
        ) : composeError ? (
          <div className="flex h-full items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 p-8 text-center text-sm leading-6 text-red-100">
            {composeError}
          </div>
        ) : (
          <iframe
            title="原型沙箱预览"
            className="h-full w-full rounded-2xl border border-zinc-800 bg-white"
            sandbox="allow-scripts allow-forms allow-modals"
            srcDoc={srcDoc}
          />
        )}
      </div>
    </div>
  );
}
