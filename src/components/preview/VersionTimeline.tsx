"use client";

import { RotateCcw } from "lucide-react";
import type { SnapshotDTO } from "@/types/contracts";
import { Button } from "@/components/ui/Button";

type VersionTimelineProps = {
  snapshots: SnapshotDTO[];
  activeSnapshotId: string | null;
  currentSnapshotId: string | null;
  rollingSnapshotId: string | null;
  onSelect: (snapshotId: string) => void;
  onRollback: (snapshotId: string) => Promise<void>;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function VersionTimeline({
  snapshots,
  activeSnapshotId,
  currentSnapshotId,
  rollingSnapshotId,
  onSelect,
  onRollback,
}: VersionTimelineProps) {
  const sorted = [...snapshots].sort((a, b) => b.version - a.version);

  if (sorted.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm leading-6 text-zinc-400">
        暂无版本记录。每次成功生成都会形成一个快照，可在这里查看与回滚。
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="space-y-4">
        {sorted.map((snapshot) => {
          const active = snapshot.id === activeSnapshotId;
          const current = snapshot.id === currentSnapshotId;
          const rolling = rollingSnapshotId === snapshot.id;

          return (
            <article
              key={snapshot.id}
              className={`relative rounded-2xl border p-4 transition-colors ${
                active ? "border-zinc-400 bg-zinc-900" : "border-zinc-800 bg-zinc-950/60"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-zinc-100">v{snapshot.version}</h3>
                    {current ? (
                      <span className="rounded-full border border-zinc-600 bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                        当前版本
                      </span>
                    ) : null}
                    {active && !current ? (
                      <span className="rounded-full border border-zinc-700 px-2 py-0.5 text-xs text-zinc-400">
                        正在预览
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-zinc-300">{snapshot.summary}</p>
                  <time className="mt-2 block text-xs text-zinc-600">{formatDate(snapshot.createdAt)}</time>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" variant={active ? "primary" : "secondary"} onClick={() => onSelect(snapshot.id)}>
                  预览此版
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={rolling}
                  onClick={() => void onRollback(snapshot.id)}
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  {rolling ? "回滚中" : "回滚"}
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
