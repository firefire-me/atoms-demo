"use client";

import { Check, ChevronDown, Code2, LoaderCircle } from "lucide-react";
import { memo, useEffect, useId, useRef, useState } from "react";
import type { LiveGenerationDTO } from "@/types/contracts";

export const GenerationProgress = memo(function GenerationProgress({
  generation,
}: { generation: LiveGenerationDTO }) {
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [activePath, setActivePath] = useState<string | null>(null);
  const codeRef = useRef<HTMLPreElement>(null);
  const followCodeRef = useRef(true);
  const panelId = useId();
  const open = expanded ?? generation.state === "generating";
  const latest = generation.files.at(-1);
  const selected = generation.files.find(file => file.path === activePath) ?? latest;
  const characters = generation.files.reduce((total, file) => total + file.content.length, 0);
  const generating = generation.state === "generating";
  const title = generating ? "正在生成代码"
    : generation.state === "complete" ? "代码已生成" : "生成未完成";

  useEffect(() => {
    if (followCodeRef.current && codeRef.current) {
      codeRef.current.scrollTop = codeRef.current.scrollHeight;
    }
  }, [selected?.content, open]);

  return (
    <div className="max-w-[88%] overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900/80" data-generation-progress>
      <button
        type="button"
        className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left hover:bg-zinc-800/60"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "收起代码生成进度" : "展开代码生成进度"}
        onClick={() => setExpanded(!open)}
      >
        {generating ? <LoaderCircle className="size-4 shrink-0 animate-spin text-zinc-300 motion-reduce:animate-none" aria-hidden="true" />
          : generation.state === "complete" ? <Check className="size-4 shrink-0 text-zinc-200" aria-hidden="true" />
          : <Code2 className="size-4 shrink-0 text-zinc-400" aria-hidden="true" />}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-zinc-100">{title}</span>
          <span className="mt-1 block truncate text-xs text-zinc-400">
            {latest ? `${generating ? `正在写入 ${latest.path}` : `${generation.files.length} 个文件`} · ${characters.toLocaleString("zh-CN")} 字符`
              : generating ? "等待模型开始输出文件……" : "未生成文件"}
          </span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-zinc-400 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {open ? (
        <div id={panelId} className="border-t border-zinc-800">
          <div className="flex flex-wrap gap-1 border-b border-zinc-800 p-2" aria-label="生成文件">
            {generation.files.map(file => (
              <button
                key={file.path} type="button" aria-pressed={selected?.path === file.path}
                className={`rounded-lg px-3 py-1.5 font-mono text-xs transition-colors ${selected?.path === file.path ? "bg-zinc-700 text-zinc-100" : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"}`}
                onClick={() => { followCodeRef.current = true; setActivePath(file.path); }}
              >{file.path}</button>
            ))}
            {!generation.files.length ? <span className="px-2 py-1 text-xs text-zinc-500">准备生成文件</span> : null}
          </div>
          <pre
            ref={codeRef}
            className="h-56 overflow-auto bg-[#0c0c0d] p-4 font-mono text-xs leading-6 text-zinc-300"
            aria-label={selected ? `${selected.path} 生成中的代码` : "等待代码输出"}
            tabIndex={0}
            onScroll={event => {
              const element = event.currentTarget;
              followCodeRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 40;
            }}
          ><code>{selected?.content || "代码会在这里实时出现……"}</code></pre>
          <p className="border-t border-zinc-800 px-4 py-2 text-xs text-zinc-500">
            {generating ? "代码正在持续写入，完成后自动更新预览。"
              : generation.state === "complete" ? "已保存版本，完整应用可在右侧预览。" : "这些代码尚未保存，上一版本保持不变。"}
          </p>
        </div>
      ) : null}
    </div>
  );
});
