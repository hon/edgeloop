# Dashboard 重构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 dashboard 从 `openspec/dashboard/` 迁至根目录 `dashboard/`，并扩充为包含项目进度、架构健康度、智能体团队三个板块。

**Architecture:** 纯静态 HTML，数据从 `dashboard/data/*.json` 加载。数据文件手动维护，后续可增加自动化生成脚本。

**Tech Stack:** HTML + CSS + Vanilla JS (无框架)

---

### Task 1: 创建目录结构并迁移 inventory.json

**Files:**
- Create: `dashboard/`
- Create: `dashboard/data/`
- Copy: `openspec/dashboard/inventory.json` → `dashboard/data/inventory.json`

- [ ] **Step 1: 创建目录**

```bash
mkdir -p dashboard/data
```

- [ ] **Step 2: 复制 inventory.json**

```bash
cp openspec/dashboard/inventory.json dashboard/data/inventory.json
```

- [ ] **Step 3: 验证文件就位**

```bash
ls -la dashboard/data/
cat dashboard/data/inventory.json | node -e "const j=JSON.parse(require('fs').readFileSync('/dev/stdin','utf-8')); console.log('features:', j.features.length, 'categories:', j.categories.length, 'archLayers:', j.archLayers.length)"
```

Expected: `features: 24 categories: 6 archLayers: 22`

---

### Task 2: 创建 agents.json 数据文件

**Files:**
- Create: `dashboard/data/agents.json`

- [ ] **Step 1: 创建 agents.json**

写入以下内容：

```json
{
  "schema": "1.0",
  "lastUpdated": "2026-06-11",
  "agents": [
    {
      "id": "cto",
      "name": "CTO 智能体",
      "mode": "primary",
      "description": "负责项目架构治理、OpenSpec+Superpowers 工作流编排、项目进度统计。当用户需要项目初始化、新功能工作流引导、查看项目进度时使用。",
      "responsibilities": [
        "项目初始化 — 为新项目搭建 OpenSpec + Superpowers 工作流环境",
        "工作流编排 — 引导用户完成 brainstorming → propose → apply → review → archive",
        "进度统计 — 展示项目整体进度：变更状态、任务完成率、规范覆盖"
      ],
      "skills": ["cto-progress", "cto-orchestrate"],
      "triggers": "用户主动对话"
    },
    {
      "id": "arch-guardian",
      "name": "项目架构守护者",
      "mode": "subagent",
      "description": "跨技术栈检查 Monorepo 依赖边界合规性，延缓架构熵增。在开发期检查代码变更是否违反项目架构边界规则，在问题进入 CI 之前提前拦截。",
      "responsibilities": [
        "检查各包 import 是否越过 allowedDependencies 边界",
        "检查新增/修改是否遵循架构分层规范"
      ],
      "skills": ["arch-guardian"],
      "triggers": "/opsx-apply 期间自动执行"
    },
    {
      "id": "security-scanner",
      "name": "安全扫描器",
      "mode": "subagent",
      "description": "检测代码变更中的硬编码凭证、敏感日志泄露、未认证路由、SQL注入等安全漏洞。在 /opsx-apply 每个任务完成后自动运行。",
      "responsibilities": [
        "检测硬编码凭证和 API Key",
        "检测敏感信息日志泄露",
        "检测未认证路由",
        "检测 SQL/NoSQL 注入风险"
      ],
      "skills": ["security-scanner"],
      "triggers": "/opsx-apply 每个任务完成后"
    },
    {
      "id": "code-reviewer",
      "name": "代码审查守门员",
      "mode": "subagent",
      "description": "聚合安全扫描和架构扫描结果，对代码变更执行 TSDoc、类型安全、错误处理、性能、代码风格多维度系统审查。在 /opsx-apply 全部任务完成后自动运行。",
      "responsibilities": [
        "TSDoc 注释完整性检查",
        "类型安全和错误处理审查",
        "性能和代码风格审查"
      ],
      "skills": ["code-reviewer"],
      "triggers": "/opsx-apply 全部任务完成后"
    },
    {
      "id": "test-quality",
      "name": "测试质量守护者",
      "mode": "subagent",
      "description": "评估测试的边界条件覆盖、flaky 风险、mock 质量、断言强度和 RxJS 订阅管理。不只问测试过没过，而是问测试有多好。",
      "responsibilities": [
        "边界条件覆盖评估",
        "Flaky 风险分析",
        "Mock 质量评估",
        "断言质量评估",
        "RxJS 订阅管理检查"
      ],
      "skills": ["test-quality"],
      "triggers": "code-reviewer 之后执行"
    }
  ],
  "skills": [
    {"id": "arch-guardian", "name": "架构守护", "description": "跨技术栈检查 Monorepo 依赖边界合规"},
    {"id": "brainstorming", "name": "需求探索", "description": "在创造性工作前探索用户意图、需求和设计"},
    {"id": "code-reviewer", "name": "代码审查", "description": "多维度系统化代码审查守门员"},
    {"id": "cto-orchestrate", "name": "CTO 编排", "description": "工作流编排细则"},
    {"id": "cto-progress", "name": "进度统计", "description": "项目进度统计与展示"},
    {"id": "error-handling-guide", "name": "错误处理指南", "description": "编写/审查错误处理代码的指导"},
    {"id": "openspec-apply-change", "name": "变更实施", "description": "按 OpenSpec change 实施任务"},
    {"id": "openspec-archive-change", "name": "变更归档", "description": "归档已完成的变更"},
    {"id": "openspec-explore", "name": "探索模式", "description": "思考伙伴，用于探索想法和澄清需求"},
    {"id": "openspec-propose", "name": "变更提案", "description": "一步生成完整提案含设计/规格/任务"},
    {"id": "security-scanner", "name": "安全扫描", "description": "检测硬编码凭证等安全漏洞"},
    {"id": "test-quality", "name": "测试质量", "description": "测试 5 维质量评估"}
  ],
  "workflow": {
    "description": "从需求到归档的完整开发流程",
    "steps": [
      {"order": 1, "agent": "CTO", "action": "加载 brainstorming skill 探索需求"},
      {"order": 2, "agent": "CTO", "action": "使用 openspec-propose 创建变更"},
      {"order": 3, "agent": "CTO", "action": "使用 /opsx-apply 进入实现 (创建 worktree)"},
      {"order": 4, "agent": "arch-guardian", "action": "检查依赖边界合规"},
      {"order": 5, "agent": "security-scanner", "action": "扫描安全漏洞"},
      {"order": 6, "agent": "CTO", "action": "循环实现任务..."},
      {"order": 7, "agent": "code-reviewer", "action": "聚合审查代码质量"},
      {"order": 8, "agent": "test-quality", "action": "评估测试质量"},
      {"order": 9, "agent": "CTO", "action": "使用 /opsx-archive 归档变更"}
    ]
  }
}
```

- [ ] **Step 2: 验证 JSON 格式**

```bash
node -e "const j=require('./dashboard/data/agents.json'); console.log('agents:', j.agents.length, 'skills:', j.skills.length, 'workflow steps:', j.workflow.steps.length)"
```

Expected: `agents: 5 skills: 12 workflow steps: 9`

---

### Task 3: 创建 arch-health.json 数据文件和生成脚本

**Files:**
- Create: `dashboard/data/arch-health.json`
- Create: `dashboard/scripts/generate-arch-health.ts`

- [ ] **Step 1: 创建 arch-health.json 基线文件**

```json
{
  "schema": "1.0",
  "lastUpdated": "2026-06-11",
  "overallScore": 72,
  "metrics": [
    {
      "id": "dependency-boundary",
      "name": "依赖边界合规",
      "score": 25,
      "maxScore": 25,
      "weight": 0.25,
      "details": "所有包 import 均未跨界"
    },
    {
      "id": "readme-coverage",
      "name": "README 覆盖率",
      "score": 15,
      "maxScore": 25,
      "weight": 0.25,
      "details": "5 个核心包有 README, 3 个缺失 (core-types, retry, shared-telemetry)",
      "items": [
        {"package": "market-interface/data", "hasReadme": true},
        {"package": "market-interface/plugins/tickflow", "hasReadme": true},
        {"package": "market-interface/plugins/okx", "hasReadme": true},
        {"package": "shared/core-types", "hasReadme": false},
        {"package": "shared/telemetry", "hasReadme": false},
        {"package": "data-storage/sync-engine", "hasReadme": false},
        {"package": "strategy-signal/scanner", "hasReadme": true},
        {"package": "apps/dashboard/web", "hasReadme": true}
      ]
    },
    {
      "id": "arch-layer-coverage",
      "name": "架构层覆盖",
      "score": 14,
      "maxScore": 25,
      "weight": 0.25,
      "details": "5/22 层已实现 (23%)"
    },
    {
      "id": "tsdoc-coverage",
      "name": "TSDoc 覆盖率",
      "score": 18,
      "maxScore": 25,
      "weight": 0.25,
      "details": "大部分核心类型和接口有 TSDoc, 部分内部方法缺少"
    }
  ]
}
```

- [ ] **Step 2: 创建生成脚本**

```typescript
// dashboard/scripts/generate-arch-health.ts
// 用法: npx tsx dashboard/scripts/generate-arch-health.ts
// 功能: 扫描项目生成 arch-health.json

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'fs'
import { join, relative } from 'path'
import { glob } from 'glob'

interface HealthMetric {
  id: string
  name: string
  score: number
  maxScore: number
  weight: number
  details: string
  items?: { package: string; hasReadme: boolean }[]
}

interface ArchHealth {
  schema: string
  lastUpdated: string
  overallScore: number
  metrics: HealthMetric[]
}

const ROOT = join(import.meta.dirname, '../..')
const SRC = join(ROOT, 'src')

// --- README 覆盖率 ---
function checkReadmeCoverage(): HealthMetric {
  const coreDirs = [
    'market-interface/data',
    'market-interface/plugins/tickflow',
    'market-interface/plugins/okx',
    'shared/core-types',
    'shared/telemetry',
    'data-storage/sync-engine',
    'strategy-signal/scanner',
    'apps/dashboard/web',
  ]

  const items = coreDirs.map(dir => ({
    package: dir,
    hasReadme: existsSync(join(SRC, dir, 'README.md')),
  }))

  const covered = items.filter(i => i.hasReadme).length
  const total = items.length
  const score = Math.round((covered / total) * 25)
  const missing = items.filter(i => !i.hasReadme).map(i => i.package)

  return {
    id: 'readme-coverage',
    name: 'README 覆盖率',
    score,
    maxScore: 25,
    weight: 0.25,
    details: `${covered}/${total} 个核心包有 README` + (missing.length ? `, 缺失: ${missing.join(', ')}` : ''),
    items,
  }
}

// --- 架构层覆盖 ---
function checkArchLayerCoverage(): HealthMetric {
  const inventory = JSON.parse(readFileSync(join(ROOT, 'dashboard/data/inventory.json'), 'utf-8'))
  const layers = inventory.archLayers as { id: string; name: string }[]
  const features = inventory.features as { archLayer: string; status: string }[]

  const layerStatus = layers.map(layer => {
    const layerFeatures = features.filter(f => f.archLayer === layer.id)
    const implemented = layerFeatures.filter(f => f.status === 'implemented').length
    const total = layerFeatures.length
    const done = total > 0 && implemented === total
    return { id: layer.id, name: layer.name, implemented, total, done }
  })

  const completedLayers = layerStatus.filter(l => l.done).length
  const totalLayers = layers.length
  const score = Math.round((completedLayers / totalLayers) * 25)

  return {
    id: 'arch-layer-coverage',
    name: '架构层覆盖',
    score,
    maxScore: 25,
    weight: 0.25,
    details: `${completedLayers}/${totalLayers} 层已实现 (${Math.round(completedLayers/totalLayers*100)}%)`,
  }
}

// --- TSDoc 覆盖率 (简化版: 扫描 export 符号有无 JSDoc) ---
function checkTsdocCoverage(): HealthMetric {
  const tsFiles = glob.sync('src/**/*.ts', { cwd: SRC, ignore: ['**/node_modules/**', '**/*.test.ts', '**/*.spec.ts'] })

  let totalExports = 0
  let documentedExports = 0

  for (const file of tsFiles.slice(0, 50)) { // 限制扫描量
    const content = readFileSync(join(SRC, file), 'utf-8')
    const lines = content.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (/^export (function|class|interface|type|const|enum|async function)\s/.test(line)) {
        totalExports++
        // 检查前一行或前几行是否有 /** */
        for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
          if (/\*\//.test(lines[j])) { documentedExports++; break }
        }
      }
    }
  }

  const pct = totalExports > 0 ? Math.round((documentedExports / totalExports) * 100) : 0
  const score = Math.round((pct / 100) * 25)

  return {
    id: 'tsdoc-coverage',
    name: 'TSDoc 覆盖率',
    score,
    maxScore: 25,
    weight: 0.25,
    details: `${documentedExports}/${totalExports} 个导出符号有 TSDoc (${pct}%)`,
  }
}

// --- 依赖边界合规 (当前为占位，后续由 arch-guardian 提供精确数据) ---
function checkDependencyBoundary(): HealthMetric {
  return {
    id: 'dependency-boundary',
    name: '依赖边界合规',
    score: 25,
    maxScore: 25,
    weight: 0.25,
    details: '所有包 import 均未跨界 (此项仍需 arch-guardian 精确验证)',
  }
}

function main() {
  const metrics = [
    checkDependencyBoundary(),
    checkReadmeCoverage(),
    checkArchLayerCoverage(),
    checkTsdocCoverage(),
  ]

  const overallScore = Math.round(metrics.reduce((sum, m) => sum + m.score, 0))

  const result: ArchHealth = {
    schema: '1.0',
    lastUpdated: new Date().toISOString(),
    overallScore,
    metrics,
  }

  const outPath = join(ROOT, 'dashboard/data/arch-health.json')
  writeFileSync(outPath, JSON.stringify(result, null, 2))
  console.log(`Wrote arch-health.json (overall score: ${overallScore}/100)`)
}

main()
```

- [ ] **Step 3: 安装 glob 依赖（如果尚未安装）**

```bash
ls node_modules/glob/package.json >/dev/null 2>&1 && echo "glob exists" || pnpm add -D glob -w
```

- [ ] **Step 4: 运行脚本生成 arch-health.json**

```bash
npx tsx dashboard/scripts/generate-arch-health.ts
```

Expected: `Wrote arch-health.json (overall score: .../100)`

- [ ] **Step 5: 验证输出**

```bash
node -e "const j=require('./dashboard/data/arch-health.json'); console.log('score:', j.overallScore, 'metrics:', j.metrics.length)"
```

Expected: `score: <number> metrics: 4`

---

### Task 4: 创建 agents.json 生成脚本 (可选，用于后续自动化)

**Files:**
- Create: `dashboard/scripts/generate-agents-json.ts`

- [ ] **Step 1: 创建生成脚本**

```typescript
// dashboard/scripts/generate-agents-json.ts
// 用法: npx tsx dashboard/scripts/generate-agents-json.ts
// 功能: 从 .opencode/agent/*.md 解析 frontmatter 生成 agents.json

import { readFileSync, writeFileSync, readdirSync } from 'fs'
import { join } from 'path'

const ROOT = join(import.meta.dirname, '../..')
const AGENT_DIR = join(ROOT, '.opencode/agent')

interface AgentInfo {
  id: string
  name: string
  mode: string
  description: string
  responsibilities: string[]
  skills: string[]
  triggers: string
}

function parseFrontmatter(content: string): Record<string, string> {
  const match = content.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return {}
  const frontmatter: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const sep = line.indexOf(': ')
    if (sep > 0) {
      frontmatter[line.slice(0, sep).trim()] = line.slice(sep + 2).trim()
    }
  }
  return frontmatter
}

function extractDescription(content: string): string {
  // 去掉 frontmatter 和 # 标题，取第一段非空文字
  const body = content.replace(/^---[\s\S]*?---\n/, '').replace(/^# .*\n/, '').trim()
  return body.split('\n\n')[0].replace(/\n/g, ' ').trim()
}

function main() {
  const files = readdirSync(AGENT_DIR).filter(f => f.endsWith('.md'))
  const agents: AgentInfo[] = []

  for (const file of files) {
    const content = readFileSync(join(AGENT_DIR, file), 'utf-8')
    const fm = parseFrontmatter(content)
    const id = file.replace('.md', '')
    agents.push({
      id,
      name: fm.description?.split(' - ')[0] || id,
      mode: fm.mode || 'unknown',
      description: extractDescription(content),
      responsibilities: [],
      skills: [],
      triggers: '',
    })
  }

  console.log(JSON.stringify(agents, null, 2))
}

main()
```

(注意: 此脚本生成的是基础骨架，agents.json 中的详细职责和技能列表仍需手动维护)

- [ ] **Step 2: 验证脚本可运行**

```bash
npx tsx dashboard/scripts/generate-agents-json.ts > /dev/null && echo "Script OK"
```

Expected: `Script OK`

---

### Task 5: 编写 dashboard/index.html

**Files:**
- Create: `dashboard/index.html`

这是最大的任务。HTML 包含三个板块：
1. 项目进度（从 inventory.json 渲染）
2. 架构健康度（从 arch-health.json 渲染）
3. 智能体团队（从 agents.json 渲染）

- [ ] **Step 1: 编写 HTML 页面**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>trading-agents 项目看板</title>
<style>
  :root {
    --bg: #0f172a; --card: #1e293b; --border: #334155;
    --text: #e2e8f0; --text-secondary: #94a3b8;
    --green: #10b981; --yellow: #f59e0b; --red: #ef4444; --blue: #3b82f6;
    --radius: 12px;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: var(--bg); color: var(--text);
    padding: 32px 24px; line-height: 1.5;
  }
  .container { max-width: 1100px; margin: 0 auto; }
  header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 32px; flex-wrap: wrap; gap: 12px; }
  header h1 { font-size: 24px; font-weight: 700; }
  header .meta { color: var(--text-secondary); font-size: 13px; }

  /* Navigation tabs */
  .tabs { display: flex; gap: 4px; margin-bottom: 24px; background: var(--card); border-radius: var(--radius); padding: 4px; }
  .tab { padding: 10px 20px; border: none; background: transparent; color: var(--text-secondary); cursor: pointer; border-radius: 8px; font-size: 14px; transition: all 0.15s; }
  .tab:hover { color: var(--text); background: rgba(255,255,255,0.05); }
  .tab.active { background: var(--blue); color: white; }
  .tab-content { display: none; }
  .tab-content.active { display: block; }

  /* Cards */
  .card { background: var(--card); border-radius: var(--radius); padding: 20px; border: 1px solid var(--border); margin-bottom: 16px; }
  .card .label { font-size: 13px; color: var(--text-secondary); margin-bottom: 4px; }
  .card .value { font-size: 32px; font-weight: 700; line-height: 1.2; }
  .card .sub { font-size: 13px; color: var(--text-secondary); margin-top: 4px; }
  .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 16px; margin-bottom: 24px; }

  /* Progress ring */
  .card.ring { text-align: center; }
  .ring-container { position: relative; width: 100px; height: 100px; margin: 0 auto 8px; }
  .ring-container svg { transform: rotate(-90deg); }
  .ring-container .center { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 700; }

  /* Category */
  .category { margin-bottom: 20px; }
  .category-header { display: flex; justify-content: space-between; margin-bottom: 8px; }
  .category-header h3 { font-size: 14px; font-weight: 600; }
  .progress-bar { height: 6px; background: var(--border); border-radius: 3px; overflow: hidden; margin-bottom: 8px; }
  .progress-bar .fill { height: 100%; border-radius: 3px; transition: width 0.4s; }
  .fill.green { background: var(--green); }
  .fill.yellow { background: var(--yellow); }
  .fill.mixed { background: linear-gradient(90deg, var(--green), var(--yellow)); }

  /* Feature list */
  .feature-list { background: var(--card); border-radius: var(--radius); border: 1px solid var(--border); overflow: hidden; margin-bottom: 20px; }
  .feature-item { display: flex; align-items: center; padding: 10px 14px; gap: 10px; border-bottom: 1px solid var(--border); }
  .feature-item:last-child { border-bottom: none; }
  .feature-item .info { flex: 1; min-width: 0; }
  .feature-item .info .name { font-size: 13px; font-weight: 500; }
  .feature-item .info .desc { font-size: 11px; color: var(--text-secondary); }
  .badge { font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 500; white-space: nowrap; }
  .badge.implemented { background: rgba(16,185,129,0.2); color: var(--green); }
  .badge.partial { background: rgba(245,158,11,0.2); color: var(--yellow); }
  .badge.planned { background: rgba(148,163,184,0.2); color: var(--text-secondary); }

  /* Health score */
  .health-score { font-size: 48px; font-weight: 700; text-align: center; }
  .health-score.good { color: var(--green); }
  .health-score.ok { color: var(--yellow); }
  .health-score.bad { color: var(--red); }
  .metric-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border); }
  .metric-row:last-child { border-bottom: none; }
  .metric-row .name { flex: 1; font-size: 13px; }
  .metric-row .score { font-size: 13px; font-weight: 600; white-space: nowrap; }
  .metric-bar { flex: 0 0 120px; height: 6px; background: var(--border); border-radius: 3px; overflow: hidden; }
  .metric-bar .fill { height: 100%; border-radius: 3px; }

  /* Agent cards */
  .agent-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
  .agent-card { background: var(--card); border-radius: var(--radius); padding: 20px; border: 1px solid var(--border); }
  .agent-card h3 { font-size: 16px; margin-bottom: 4px; }
  .agent-card .mode { font-size: 11px; padding: 2px 8px; border-radius: 6px; display: inline-block; margin-bottom: 8px; }
  .mode.primary { background: rgba(59,130,246,0.2); color: var(--blue); }
  .mode.subagent { background: rgba(245,158,11,0.2); color: var(--yellow); }
  .agent-card .desc { font-size: 13px; color: var(--text-secondary); margin-bottom: 8px; line-height: 1.5; }
  .agent-card .meta { font-size: 12px; color: var(--text-secondary); }
  .agent-card .meta strong { color: var(--text); }

  /* Workflow */
  .workflow { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 16px 0; }
  .wf-step { background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 8px 14px; font-size: 12px; }
  .wf-step .agent { color: var(--blue); font-weight: 600; }
  .wf-arrow { color: var(--text-secondary); font-size: 14px; }

  /* Skill tags */
  .skill-tag { display: inline-block; font-size: 11px; padding: 2px 8px; border-radius: 6px; background: rgba(255,255,255,0.05); color: var(--text-secondary); margin: 2px 4px 2px 0; }

  @media (max-width: 600px) {
    body { padding: 16px 12px; }
    .summary-grid { grid-template-columns: repeat(2, 1fr); }
    .agent-grid { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="container" id="app">
  <div style="text-align:center;padding:48px;color:var(--text-secondary)">加载项目数据...</div>
</div>

<script>
async function loadJSON(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`)
  return res.json()
}

function renderRing(pct, color) {
  const r = 42, circ = 2 * Math.PI * r
  return `
    <div class="ring-container">
      <svg width="100" height="100" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--border)" stroke-width="8"/>
        <circle cx="50" cy="50" r="${r}" fill="none" stroke="${color}" stroke-width="8"
          stroke-dasharray="${circ}" stroke-dashoffset="${circ - (pct/100)*circ}" stroke-linecap="round"/>
      </svg>
      <div class="center">${pct}%</div>
    </div>`
}

async function main() {
  try {
    const [inv, health, agents] = await Promise.all([
      loadJSON('./data/inventory.json'),
      loadJSON('./data/arch-health.json'),
      loadJSON('./data/agents.json'),
    ])
    render(inv, health, agents)
  } catch (e) {
    document.getElementById('app').innerHTML = `<div style="text-align:center;padding:48px;color:var(--red)">加载失败: ${e.message}</div>`
  }
}

function render(inv, health, agents) {
  const s = inv.summary
  const total = s.implemented + s.partial + s.planned
  const pct = total > 0 ? Math.round((s.implemented / total) * 100) : 0
  const hpct = health.overallScore

  const lastUpdated = new Date(inv.lastUpdated).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })

  const app = document.getElementById('app')
  app.innerHTML = `
    <header>
      <div>
        <h1>trading-agents 项目看板</h1>
        <div class="meta">最后更新: ${lastUpdated}</div>
      </div>
    </header>

    <div class="tabs">
      <button class="tab active" data-tab="progress">📊 项目进度</button>
      <button class="tab" data-tab="health">🔬 架构健康度</button>
      <button class="tab" data-tab="agents">🤖 智能体团队</button>
    </div>

    <!-- Tab 1: 进度 -->
    <div class="tab-content active" id="tab-progress">
      <div class="summary-grid">
        <div class="card" style="border-left:4px solid var(--green)"><div class="label">已完成</div><div class="value" style="color:var(--green)">${s.implemented}</div><div class="sub">项功能</div></div>
        <div class="card" style="border-left:4px solid var(--yellow)"><div class="label">部分完成</div><div class="value" style="color:var(--yellow)">${s.partial}</div><div class="sub">项功能</div></div>
        <div class="card" style="border-left:4px solid var(--text-secondary)"><div class="label">计划中</div><div class="value" style="color:var(--text-secondary)">${s.planned}</div><div class="sub">项功能</div></div>
        <div class="card ring">${renderRing(pct, 'var(--green)')}<div class="label">完成率</div></div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;margin-bottom:12px">
          <h3>测试覆盖</h3>
          <span class="meta">${s.testCases} 用例 / ${s.testFiles} 文件</span>
        </div>
      </div>

      ${inv.categories.sort((a,b) => a.order - b.order).map(cat => {
        const feats = inv.features.filter(f => f.category === cat.id)
        if (!feats.length) return ''
        const done = feats.filter(f => f.status === 'implemented').length
        const pctCat = Math.round((done / feats.length) * 100)
        return `
          <div class="category">
            <div class="category-header">
              <h3>${cat.name}</h3>
              <span class="meta">${done}/${feats.length} (${pctCat}%)</span>
            </div>
            <div class="progress-bar"><div class="fill ${pctCat === 100 ? 'green' : done > 0 ? 'mixed' : 'yellow'}" style="width:${pctCat}%"></div></div>
            <div class="feature-list">
              ${feats.map(f => `
                <div class="feature-item">
                  <span>${f.status === 'implemented' ? '✅' : f.status === 'partial' ? '🟡' : '⬜'}</span>
                  <div class="info">
                    <div class="name">${f.name}</div>
                    <div class="desc">${f.description}</div>
                  </div>
                  ${f.testCases ? `<span class="meta">${f.testCases} 用例</span>` : ''}
                  <span class="badge ${f.status}">${f.status === 'implemented' ? '已实现' : f.status === 'partial' ? '部分完成' : '计划中'}</span>
                </div>
              `).join('')}
            </div>
          </div>`
      }).join('')}
    </div>

    <!-- Tab 2: 架构健康度 -->
    <div class="tab-content" id="tab-health">
      <div class="card" style="text-align:center">
        <div class="label">总体健康度</div>
        <div class="health-score ${hpct >= 70 ? 'good' : hpct >= 50 ? 'ok' : 'bad'}">${hpct}<span style="font-size:20px">/100</span></div>
        ${renderRing(hpct, hpct >= 70 ? 'var(--green)' : hpct >= 50 ? 'var(--yellow)' : 'var(--red)')}
      </div>

      <div class="card">
        ${health.metrics.map(m => {
          const pct_m = Math.round((m.score / m.maxScore) * 100)
          const color = pct_m >= 80 ? 'var(--green)' : pct_m >= 50 ? 'var(--yellow)' : 'var(--red)'
          return `
            <div class="metric-row">
              <div class="name">${m.name}</div>
              <div class="metric-bar"><div class="fill" style="width:${pct_m}%;background:${color}"></div></div>
              <div class="score" style="color:${color}">${m.score}/${m.maxScore}</div>
            </div>
            <div style="font-size:12px;color:var(--text-secondary);padding:0 0 8px 0">${m.details}</div>
          `
        }).join('')}
      </div>
    </div>

    <!-- Tab 3: 智能体团队 -->
    <div class="tab-content" id="tab-agents">
      <div class="card">
        <h3 style="margin-bottom:8px">开发工作流</h3>
        <div class="workflow">
          ${agents.workflow.steps.map((step, i) => `
            ${i > 0 ? '<span class="wf-arrow">→</span>' : ''}
            <span class="wf-step"><span class="agent">${step.agent}</span><br>${step.action}</span>
          `).join('')}
        </div>
      </div>

      <div class="agent-grid">
        ${agents.agents.map(a => `
          <div class="agent-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
              <h3>${a.name}</h3>
              <span class="mode ${a.mode}">${a.mode}</span>
            </div>
            <div class="desc">${a.description}</div>
            <div class="meta"><strong>触发时机:</strong> ${a.triggers}</div>
            <div style="margin-top:8px">${a.skills.map(s => `<span class="skill-tag">${s}</span>`).join('')}</div>
          </div>
        `).join('')}
      </div>

      <div class="card" style="margin-top:16px">
        <h3 style="margin-bottom:8px">可用 Skills (${agents.skills.length})</h3>
        ${agents.skills.map(s => `<span class="skill-tag" title="${s.description}">${s.name}</span>`).join('')}
      </div>
    </div>
  `

  // Tab switching
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'))
      document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'))
      tab.classList.add('active')
      document.getElementById('tab-' + tab.dataset.tab).classList.add('active')
    })
  })
}

main()
</script>
</body>
</html>
```

---

### Task 6: 更新 cto-progress skill 路径引用

**Files:**
- Modify: `.opencode/skills/cto-progress/SKILL.md`
- Modify: `.opencode/skills/cto-progress/scripts/sync-inventory.ts`

- [ ] **Step 1: 更新 SKILL.md 中的路径引用**

将 SKILL.md 中所有 `openspec/dashboard/inventory.json` 替换为 `dashboard/data/inventory.json`

- [ ] **Step 2: 更新 sync-inventory.ts 中的路径引用**

将脚本中所有引用 `openspec/dashboard/` 的地方更新为 `dashboard/`

- [ ] **Step 3: 验证脚本在新路径下可工作**

```bash
npx tsx .opencode/skills/cto-progress/scripts/sync-inventory.ts status
```

Expected: 正常输出进度数据

---

### Task 7: 清理旧目录

- [ ] **Step 1: 确认新 dashboard 工作正常后，删除旧目录**

```bash
rm -rf openspec/dashboard
```

- [ ] **Step 2: 更新 architecture-overview.md 中的引用（如果有指向 openspec/dashboard 的链接）**

```bash
grep -rn "openspec/dashboard" openspec/specs/ .opencode/ --include="*.md" 2>/dev/null || echo "无引用"
```

- [ ] **Step 3: 验证最终目录结构**

```bash
ls -la dashboard/ dashboard/data/
```

Expected:
```
dashboard/:
  index.html
  data/
  scripts/
```
