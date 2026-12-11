# 原子工坊 Atoms-Demo

对话驱动的应用原型工坊：用自然语言描述需求，智能体流式生成可交互的单文件网页应用，并在受限沙箱中实时预览、多轮迭代、版本回滚与代码导出。

> ROOT AI Native 全栈工程师笔试作品。对标 Atoms（atoms.dev）的核心体验：智能体驱动代码生成 + 可视化网页展示。

## 核心能力

- **对话式生成**：自然语言描述 → 智能体按结构化 JSON 契约产出 `index.html / style.css / app.js` 三件套
- **流式体验**：自然语言回复与代码进度分别实时返回，对话中可查看正在生成的 HTML/CSS/JS；完整产物保存后更新右侧沙箱
- **真实可交互**：生成的应用运行在隔离 iframe 中，按钮和表单可直接操作；预览通过按项目隔离的存储适配支持 localStorage，刷新后恢复数据
- **多轮迭代**：携带历史对话与当前快照上下文，支持增量修改，每次生成形成不可变版本快照
- **版本回滚**：版本时间线一键回退到任意历史快照
- **代码导出**：一键导出内联单文件 HTML（双击即开）或三件套 ZIP
- **无 Key 降级**：未配置模型 Key 时自动启用内置 Mock 生成器，主流程零配置可体验

## 技术栈

| 层 | 选型 |
| --- | --- |
| 框架 | Next.js 16（App Router、React 19、Turbopack）+ TypeScript |
| 样式 | Tailwind CSS v4 + lucide-react |
| 数据库 | SQLite + Prisma 6（Project / Message / Snapshot 三表） |
| 模型 | 硅基流动 SiliconFlow（OpenAI 兼容协议，DeepSeek-V3.1） |
| 流式 | SSE（Web ReadableStream） |
| 预览沙箱 | iframe `srcDoc` + `sandbox` 隔离（禁同源） |
| 部署 | Docker + 持久卷（Railway / Render） |

## 本地运行（最小路径）

```bash
# 1. 安装依赖
npm install

# 2. 准备环境变量
cp .env.example .env
#   填入 SILICONFLOW_API_KEY；留空则自动走 Mock 生成器

# 3. 初始化数据库
npx prisma migrate dev

# 4. 启动
npm run dev
# 打开 http://localhost:3000
```

生产模式：

```bash
npm run build && npm run start
```

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | SQLite 文件路径，默认 `file:./dev.db` |
| `SILICONFLOW_API_KEY` | 硅基流动 Key；**留空自动降级 Mock** |
| `SILICONFLOW_BASE_URL` | 默认 `https://api.siliconflow.cn/v1` |
| `SILICONFLOW_CHAT_MODEL` | 默认 `deepseek-ai/DeepSeek-V3.1` |
| `GENERATION_TIMEOUT_MS` | 模型请求总超时，默认 180000 毫秒 |
| `GENERATION_IDLE_TIMEOUT_MS` | 模型无响应超时，默认 45000 毫秒 |

## Docker 部署

```bash
# 本地验证（数据持久化在命名卷）
docker compose up --build

# 推送 Railway / Render：连接仓库后用根目录 Dockerfile 构建，
# 挂载持久卷到 /app/data，并配置上述环境变量即可
```

## 架构与关键设计

- **生成契约**：模型被约束输出单块 JSON（`reply` 自然语言 + `mode` + `files` 文件集合），自然语言与代码分离
- **解析容错**：三级降级（代码块提取/首尾截取 → 尾逗号修复重试 → 失败保旧快照），任何解析失败都不会污染上一个可用版本
- **流式净化**：`ReplyStreamExtractor` 从原始 JSON 流中增量提取 `reply` 文本，对话气泡只显示自然语言，绝不泄露代码
- **实时代码**：`FileStreamExtractor` 增量解码文件内容，支持半包和转义；前端按 50ms 批量更新可折叠代码面板，完成后自动收起，手动滚动时保持当前位置
- **生成进度**：模型开始输出后切换到生成界面，事务前切换到保存版本；页面显示等待时间，并支持停止生成及超时恢复，保留上一个可用版本
- **安全隔离**：iframe 不带 `allow-same-origin`，生成脚本无法访问主站；文件路径白名单校验防目录穿越
- **预览存储**：启动生成脚本前注入同步存储适配，通过校验来源与通道的消息保存本项目的数据；导出的 HTML 使用原生 localStorage
- **事务一致性**：用户消息、助手消息、快照、当前版本指针在同一数据库事务内提交

目录结构见 `src/`：`app/api`（路由）、`lib/agent`（编排/解析）、`lib/llm`（模型与 Mock）、`lib/sandbox`（预览拼装）、`components`（三栏工作台）。
