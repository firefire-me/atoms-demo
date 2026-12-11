import type { FileAsset } from '@/types/contracts'

/**
 * 沙箱预览：把 FileAsset 文件集合拼装为单个 iframe srcDoc 文档。
 * 纯字符串处理，不 eval、不引入任何远程资源。
 */

const PLAIN_FILE_RE = /^[A-Za-z0-9_-]+\.(html|css|js)$/

/** 路径安全校验：只允许 plain 文件名，禁止目录穿越与绝对路径 */
export function assertSafePath(path: string): void {
  if (!PLAIN_FILE_RE.test(path)) {
    throw new Error(`不安全的文件路径，已拒收: ${path}`)
  }
}

export function assertSafeFiles(files: FileAsset[]): void {
  const seen = new Set<string>()
  for (const file of files) {
    assertSafePath(file.path)
    if (seen.has(file.path)) {
      throw new Error(`重复的文件路径: ${file.path}`)
    }
    seen.add(file.path)
  }
  if (!files.some((f) => f.path === 'index.html')) {
    throw new Error('文件集合缺少 index.html')
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 将三件套内联进 index.html：
 * - <link rel="stylesheet" href="style.css"> 替换为 <style>...</style>，无标签则注入 </head> 前
 * - <script src="app.js"></script> 替换为内联脚本，无标签则注入 </body> 前
 */
export function composeSrcDoc(files: FileAsset[]): string {
  assertSafeFiles(files)
  const byPath = new Map(files.map((f) => [f.path, f.content]))
  let html = byPath.get('index.html') ?? ''
  const css = byPath.get('style.css')
  const js = byPath.get('app.js')

  if (css !== undefined) {
    const linkTag = new RegExp(
      `<link[^>]*href=["']${escapeRegExp('style.css')}["'][^>]*\\/?>`,
      'i',
    )
    if (linkTag.test(html)) {
      html = html.replace(linkTag, () => `<style>\n${css}\n</style>`)
    } else if (html.includes('</head>')) {
      html = html.replace('</head>', () => `  <style>\n${css}\n  </style>\n</head>`)
    }
  }

  if (js !== undefined) {
    const scriptTag = new RegExp(
      `<script[^>]*src=["']${escapeRegExp('app.js')}["'][^>]*>\\s*<\\/script>`,
      'i',
    )
    if (scriptTag.test(html)) {
      html = html.replace(scriptTag, () => `<script>\n${js}\n</script>`)
    } else if (html.includes('</body>')) {
      html = html.replace('</body>', () => `  <script>\n${js}\n  </script>\n</body>`)
    }
  }

  return html
}
