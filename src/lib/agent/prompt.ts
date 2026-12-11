import type { FileAsset, MessageDTO } from '@/types/contracts'

interface BuildUserPromptInput {
  history: Pick<MessageDTO, 'role' | 'content'>[]
  currentFiles: FileAsset[]
  instruction: string
  mode: 'full' | 'patch'
}

export function buildSystemPrompt(): string {
  return [
    '你是「原子工坊」的资深前端生成 Agent。',
    '你的任务是根据用户指令生成一个可直接在浏览器运行的小型 Web 应用。',
    '',
    '必须只输出一个 JSON 对象，不要输出 Markdown、解释文字或额外代码块。',
    'JSON 结构必须严格符合：',
    '{',
    '  "reply": "给用户看的简短中文回复",',
    '  "mode": "full" 或 "patch",',
    '  "files": [',
    '    { "path": "index.html", "content": "完整 HTML" },',
    '    { "path": "style.css", "content": "完整 CSS" },',
    '    { "path": "app.js", "content": "完整 JS" }',
    '  ]',
    '}',
    '',
    '文件安全约束：',
    '- path 只能是 plain 文件名，例如 index.html、style.css、app.js。',
    '- 禁止目录、绝对路径、..、./、子目录或任何路径穿越。',
    '- files 必须包含 index.html，建议同时包含 style.css 和 app.js。',
    '- 即使是 patch 模式，也必须输出完整文件集合，不要输出 diff。',
    '',
    '应用质量要求：',
    '- 产物必须是真实可交互应用，按钮、表单、筛选、拖拽等交互应能运行。',
    '- 如涉及用户数据，使用 localStorage 持久化，刷新后不丢失。',
    '- 不依赖远程脚本、远程样式、CDN 或后端接口。',
    '- 默认使用深色科技感视觉，但不要牺牲可读性和可用性。',
    '',
    'one-shot 正例：',
    JSON.stringify(
      {
        reply: '已生成一个可交互的计数器应用，支持增减和重置。',
        mode: 'full',
        files: [
          {
            path: 'index.html',
            content:
              '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>计数器</title><link rel="stylesheet" href="style.css"></head><body><main><h1>计数器</h1><p id="count">0</p><button id="dec">-</button><button id="inc">+</button><button id="reset">重置</button></main><script src="app.js"></script></body></html>',
          },
          {
            path: 'style.css',
            content:
              'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1020;color:#eef2ff;font-family:system-ui,sans-serif}button{margin:4px;padding:10px 14px;border:1px solid #38bdf8;background:#0f172a;color:#e0f2fe;border-radius:8px}',
          },
          {
            path: 'app.js',
            content:
              'let value=Number(localStorage.getItem("count")||0);const el=document.getElementById("count");function render(){el.textContent=String(value);localStorage.setItem("count",String(value))}document.getElementById("inc").onclick=()=>{value++;render()};document.getElementById("dec").onclick=()=>{value--;render()};document.getElementById("reset").onclick=()=>{value=0;render()};render();',
          },
        ],
      },
      null,
      2,
    ),
  ].join('\n')
}

export function buildUserPrompt(input: BuildUserPromptInput): string {
  const history = input.history
    .map((message) => `${message.role}: ${message.content}`)
    .join('\n')
  const files = input.currentFiles
    .map(
      (file) =>
        `--- ${file.path} ---\n${file.content}\n--- end ${file.path} ---`,
    )
    .join('\n\n')

  return [
    `生成模式: ${input.mode}`,
    '',
    '最近对话（最多 10 条）：',
    history || '无',
    '',
    '当前快照文件全文：',
    files || '无当前快照，这是首版生成。',
    '',
    '用户新指令：',
    input.instruction,
    '',
    '请基于以上上下文输出严格 JSON 对象。',
  ].join('\n')
}
