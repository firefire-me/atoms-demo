import type { AgentGeneration } from '@/types/contracts'

interface MockGenerationInput {
  prompt: string
  mode?: 'full' | 'patch'
}

const commonCss = [
  ':root{color-scheme:dark;--bg:#070b14;--panel:#0f172a;--panel2:#111827;--line:#243244;--text:#e5f0ff;--muted:#8fa3bd;--accent:#22d3ee;--green:#34d399;--pink:#fb7185}',
  '*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(circle at 20% 10%,rgba(34,211,238,.2),transparent 32rem),linear-gradient(135deg,#070b14,#111827 55%,#0b1020);color:var(--text);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}',
  'button,input,textarea{font:inherit}button{cursor:pointer;border:0;border-radius:10px;padding:10px 14px;background:linear-gradient(135deg,var(--accent),#60a5fa);color:#03111f;font-weight:800;box-shadow:0 10px 30px rgba(34,211,238,.18)}button.secondary{background:#172033;color:var(--text);border:1px solid var(--line);box-shadow:none}button.danger{background:rgba(251,113,133,.16);color:#fecdd3;border:1px solid rgba(251,113,133,.35);box-shadow:none}',
  'input,textarea{width:100%;border:1px solid var(--line);border-radius:10px;background:#0b1221;color:var(--text);padding:12px;outline:none}input:focus,textarea:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(34,211,238,.14)}',
  '.shell{width:min(1120px,calc(100vw - 32px));margin:0 auto;padding:32px 0 48px}.top{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:24px}.brand{display:flex;align-items:center;gap:12px}.logo{width:42px;height:42px;border-radius:12px;background:linear-gradient(135deg,#22d3ee,#818cf8);box-shadow:0 0 30px rgba(34,211,238,.38)}h1{margin:0;font-size:clamp(28px,4vw,48px);letter-spacing:0}p{color:var(--muted);line-height:1.65}.panel{background:rgba(15,23,42,.78);border:1px solid rgba(148,163,184,.18);border-radius:16px;box-shadow:0 24px 80px rgba(0,0,0,.3);backdrop-filter:blur(14px)}.grid{display:grid;gap:16px}@media(max-width:760px){.top{align-items:flex-start;flex-direction:column}.shell{width:min(100vw - 24px,1120px);padding-top:20px}}',
].join('\n')

function todoApp(mode: 'full' | 'patch'): AgentGeneration {
  return {
    reply: '已生成待办清单应用，支持新增、完成切换、删除和 localStorage 持久化。',
    mode,
    files: [
      {
        path: 'index.html',
        content:
          '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>星链待办</title><link rel="stylesheet" href="style.css"></head><body><main class="shell"><header class="top"><div class="brand"><div class="logo"></div><div><h1>星链待办</h1><p>把零散任务收束成清晰轨道。</p></div></div><button id="clearDone" class="secondary">清理已完成</button></header><section class="panel task-panel"><form id="todoForm"><input id="todoInput" autocomplete="off" placeholder="输入新任务，例如：完善演示脚本"><button type="submit">新增</button></form><div class="stats"><span id="total">0 项任务</span><span id="done">0 项完成</span></div><ul id="todoList" class="todo-list"></ul></section></main><script src="app.js"></script></body></html>',
      },
      {
        path: 'style.css',
        content:
          commonCss +
          '\n.task-panel{padding:18px}form{display:grid;grid-template-columns:1fr auto;gap:12px}.stats{display:flex;justify-content:space-between;color:var(--muted);font-size:14px;padding:16px 2px}.todo-list{list-style:none;margin:0;padding:0;display:grid;gap:10px}.todo{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:14px;border:1px solid var(--line);border-radius:14px;background:rgba(17,24,39,.7)}.todo input{width:18px;height:18px}.todo.done span{text-decoration:line-through;color:#64748b}@media(max-width:620px){form{grid-template-columns:1fr}.todo{grid-template-columns:auto 1fr}.todo button{grid-column:2}}',
      },
      {
        path: 'app.js',
        content:
          'const key="atoms.todo.tasks";const list=document.getElementById("todoList");const form=document.getElementById("todoForm");const input=document.getElementById("todoInput");const total=document.getElementById("total");const done=document.getElementById("done");let tasks=JSON.parse(localStorage.getItem(key)||"[]");function save(){localStorage.setItem(key,JSON.stringify(tasks))}function render(){list.innerHTML="";tasks.forEach(task=>{const li=document.createElement("li");li.className="todo"+(task.done?" done":"");const box=document.createElement("input");box.type="checkbox";box.checked=task.done;box.onchange=()=>{task.done=box.checked;save();render()};const span=document.createElement("span");span.textContent=task.title;const del=document.createElement("button");del.className="danger";del.textContent="删除";del.onclick=()=>{tasks=tasks.filter(item=>item.id!==task.id);save();render()};li.append(box,span,del);list.append(li)});total.textContent=tasks.length+" 项任务";done.textContent=tasks.filter(t=>t.done).length+" 项完成"}form.onsubmit=e=>{e.preventDefault();const title=input.value.trim();if(!title)return;tasks.unshift({id:crypto.randomUUID(),title,done:false});input.value="";save();render()};document.getElementById("clearDone").onclick=()=>{tasks=tasks.filter(t=>!t.done);save();render()};render();',
      },
    ],
  }
}

function kanbanApp(mode: 'full' | 'patch'): AgentGeneration {
  return {
    reply: '已生成三列看板应用，支持新增卡片、拖拽流转和 localStorage 保存。',
    mode,
    files: [
      {
        path: 'index.html',
        content:
          '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>脉冲看板</title><link rel="stylesheet" href="style.css"></head><body><main class="shell"><header class="top"><div class="brand"><div class="logo"></div><div><h1>脉冲看板</h1><p>拖动任务，在节奏中推进交付。</p></div></div></header><form id="cardForm" class="panel add"><input id="cardTitle" placeholder="新增卡片标题"><button type="submit">添加到待办</button></form><section id="board" class="board"></section></main><script src="app.js"></script></body></html>',
      },
      {
        path: 'style.css',
        content:
          commonCss +
          '\n.add{display:grid;grid-template-columns:1fr auto;gap:12px;padding:16px;margin-bottom:16px}.board{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.column{padding:14px;min-height:360px}.column h2{font-size:17px;margin:0 0 12px;display:flex;justify-content:space-between}.drop{display:grid;gap:10px;min-height:280px}.card{padding:14px;border:1px solid var(--line);border-radius:14px;background:linear-gradient(180deg,rgba(30,41,59,.95),rgba(15,23,42,.92));box-shadow:0 12px 34px rgba(0,0,0,.2)}.card:active{opacity:.75}.card button{margin-top:10px;width:100%}.over{outline:2px solid rgba(34,211,238,.55)}@media(max-width:820px){.board{grid-template-columns:1fr}.add{grid-template-columns:1fr}}',
      },
      {
        path: 'app.js',
        content:
          'const key="atoms.kanban.cards";const columns=[["todo","待办"],["doing","进行中"],["done","已完成"]];let cards=JSON.parse(localStorage.getItem(key)||"null")||[{id:"a",title:"梳理核心流程",status:"todo"},{id:"b",title:"打磨交互细节",status:"doing"},{id:"c",title:"发布演示版本",status:"done"}];const board=document.getElementById("board");function save(){localStorage.setItem(key,JSON.stringify(cards))}function render(){board.innerHTML="";columns.forEach(([id,label])=>{const col=document.createElement("section");col.className="panel column";col.dataset.status=id;const items=cards.filter(c=>c.status===id);col.innerHTML="<h2><span>"+label+"</span><small>"+items.length+"</small></h2><div class=\\"drop\\"></div>";const drop=col.querySelector(".drop");items.forEach(card=>{const el=document.createElement("article");el.className="card";el.draggable=true;el.dataset.id=card.id;el.innerHTML="<strong>"+card.title+"</strong><button class=\\"danger\\">删除</button>";el.addEventListener("dragstart",e=>e.dataTransfer.setData("text/plain",card.id));el.querySelector("button").onclick=()=>{cards=cards.filter(item=>item.id!==card.id);save();render()};drop.append(el)});col.addEventListener("dragover",e=>{e.preventDefault();col.classList.add("over")});col.addEventListener("dragleave",()=>col.classList.remove("over"));col.addEventListener("drop",e=>{e.preventDefault();col.classList.remove("over");const card=cards.find(item=>item.id===e.dataTransfer.getData("text/plain"));if(card){card.status=id;save();render()}});board.append(col)})}document.getElementById("cardForm").onsubmit=e=>{e.preventDefault();const input=document.getElementById("cardTitle");const title=input.value.trim();if(!title)return;cards.unshift({id:crypto.randomUUID(),title,status:"todo"});input.value="";save();render()};render();',
      },
    ],
  }
}

function landingPage(mode: 'full' | 'patch'): AgentGeneration {
  return {
    reply: '已生成 AI 产品落地页，包含头部、特性、数据展示和行动召唤。',
    mode,
    files: [
      {
        path: 'index.html',
        content:
          '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>AtomOS AI</title><link rel="stylesheet" href="style.css"></head><body><main class="shell"><nav class="top"><div class="brand"><div class="logo"></div><strong>AtomOS AI</strong></div><button id="cta">预约演示</button></nav><section class="hero"><h1>把想法压缩成可运行原型</h1><p>AtomOS AI 让产品、设计和工程团队用自然语言快速生成、迭代并验证交互体验。</p><div class="actions"><button id="start">开始体验</button><button class="secondary" id="demo">查看能力</button></div></section><section class="grid cards"><article class="panel"><h2>生成链路</h2><p>从需求到三件套代码，保持结构清晰。</p></article><article class="panel"><h2>版本快照</h2><p>每次迭代都可追踪、可回滚、可导出。</p></article><article class="panel"><h2>本地预览</h2><p>安全内联运行，无需额外部署。</p></article></section><section class="panel metrics"><div><strong>6x</strong><span>原型速度</span></div><div><strong>98%</strong><span>上下文保留</span></div><div><strong>1min</strong><span>导出交付</span></div></section></main><script src="app.js"></script></body></html>',
      },
      {
        path: 'style.css',
        content:
          commonCss +
          '\n.hero{padding:72px 0 54px}.hero h1{max-width:820px}.hero p{max-width:660px;font-size:18px}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:22px}.cards{grid-template-columns:repeat(3,1fr);margin:18px 0}.cards article{padding:20px}.cards h2{margin:0}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:24px;text-align:center}.metrics strong{display:block;font-size:42px;color:var(--accent)}.metrics span{color:var(--muted)}@media(max-width:820px){.hero{padding:44px 0 32px}.cards,.metrics{grid-template-columns:1fr}}',
      },
      {
        path: 'app.js',
        content:
          'function pulse(text){const old=document.title;document.title=text;setTimeout(()=>document.title=old,1200)}document.getElementById("cta").onclick=()=>pulse("已收到预约意向");document.getElementById("start").onclick=()=>window.scrollTo({top:document.querySelector(".cards").offsetTop,behavior:"smooth"});document.getElementById("demo").onclick=()=>window.scrollTo({top:document.querySelector(".metrics").offsetTop,behavior:"smooth"});',
      },
    ],
  }
}

export function createMockGeneration(input: MockGenerationInput): AgentGeneration {
  const prompt = input.prompt.toLowerCase()
  const mode = input.mode ?? 'full'

  if (/todo|待办|清单/.test(prompt)) {
    return todoApp(mode)
  }
  if (/kanban|看板|拖拽|任务管理/.test(prompt)) {
    return kanbanApp(mode)
  }
  if (/landing|落地页|营销|官网|产品/.test(prompt)) {
    return landingPage(mode)
  }

  return landingPage(mode)
}

export async function* streamMockGeneration(
  input: MockGenerationInput,
): AsyncGenerator<string> {
  const text = JSON.stringify(createMockGeneration(input), null, 2)

  for (let index = 0; index < text.length; index += 96) {
    yield text.slice(index, index + 96)
    await new Promise((resolve) => setTimeout(resolve, 16))
  }
}
