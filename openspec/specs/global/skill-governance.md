# Skill 治理指南

> 定义项目 Skill 从出生到消亡的完整治理规则。与 `ai-coding-capability.md`（能力清单 — 有什么）互补，本指南聚焦治理规则（怎么管）。
>
> 知识来源：[Lessons from Building Claude Code: How We Use Skills](https://x.com/trq212/status/2033949937936085378) — Anthropic 内部数百个 Skill 的实战经验沉淀。
>
> ⚠️ **平台差异**：原文基于 Claude Code 平台，本项目使用 **OpenCode**。关键差异点：
> - Claude Code 的 `PreToolUse` hook → OpenCode 尚无等价机制，触发统计暂用变更引用计数替代。**注意：这是代理指标（proxy metric），详见 §4.1.1**
> - Claude Code 的 `${CLAUDE_PLUGIN_DATA}` → OpenCode 需确认等价持久化路径
> - Claude Code 的 Plugin Marketplace → OpenCode 无此机制，仅用 repo 内 `.opencode/skills/` 分发
> - 凡涉及 Claude Code 特有能力的规则，已在下文中标注 OpenCode 替代方案
>
> > 🔮 **未来方向**：若 OpenCode 后续原生支持 hook 机制（或社区以插件形式提供），则切换为 Anthropic 方案——基于实际触发次数（而非引用计数）推进生命周期。届时代理指标的所有临时规则同步废弃。

## §1 定位与范围

### 1.1 一句话

定义 Skill 全生命周期的治理规则：怎么产生、怎么组织、怎么演化、怎么废弃、怎么验证。`knowledge-curator` 智能体作为自动化执行者。

> ⚠️ **当前状态**：`knowledge-curator` agent 已创建（原 `docs-curator` 改名并扩展职责 — 2026-06-18），轻型模式和全量模式尚在开发中，当前提供文档同步 + 知识层维护 + 经验捕获能力。Lesson frontmatter 已按新字段（`topic`/`gotcha`/`related_skills`）完成迁移（2026-06-18）。详见 [§11 实施路线图](#11-实施路线图)。

### 1.2 与 `ai-coding-capability.md` 的关系

| 文档 | 定位 | 问题 |
|------|------|------|
| `ai-coding-capability.md` | 能力清单 | **有什么** Skill / Agent / Command |
| `skill-governance.md`（本文档） | 治理规则 | **怎么管** Skill 的创建/维护/废弃 |

### 1.3 治理原则

| 原则 | 含义 |
|------|------|
| **自动化 > 人工** | 重复检测、孤儿识别、生命周期推进由 knowledge-curator 自动执行 |
| **规模驱动** | 治理自动化程度与 Skill 数量成正比：< 20 个时仅使用 3 阶段生命周期 + 轻型模式；≥ 20 个后按需引入完整 5 阶段 + 全量模式 |
| **渐进披露** | Skill 主文件只写核心，详细清单/示例/约定放到 `references/` |
| **资产不删除** | 升格后原资产保留（标记关系），废弃后移动到 archive/ |
| **可见性优于阻断** | 知识治理系统**报告问题而非阻断创新**：CRITICAL 项进入 CTO 审查列表，由人决策，不自动阻止新 Skill 创建。符合 Anthropic"先放行、后观察、自然淘汰"理念 |

---

## §2 Skill 分类体系

### 2.1 七分类

基于 Anthropic 9 类 Skill 框架裁剪适配，保留对交易系统项目有直接价值的 7 类：

| # | 分类标签 | 说明 | 现有 Skill | 规划中 |
|---|---------|------|-----------|--------|
| ① | `library-api-reference` | 库/SDK/框架的正确用法、边界情况、常见坑 | `error-handling-guide` | `rxjs-best-practices` |
| ② | `product-verification` | 端到端验证：驱动 UI/API 执行操作 + 断言状态 | — | `ws-data-verifier`、`strategy-backtest-verifier` |
| ③ | `data-fetching-analysis` | 数据拉取、查询模式、完整性校验 | — | `market-data-query` / `data-integrity` |
| ⑤ | `code-scaffolding` | 代码脚手架与模板生成 | — | `plugin-scaffold` |
| ⑥ | `code-quality-review` | 代码质量与审查 | `code-reviewer`、`security-scanner`、`arch-guardian`、`test-quality` | — |
| ⑦ | `ci-cd-deployment` | CI/CD 与部署 | — | `release-manager` |
| ⑧ | `runbooks` | 排障手册（症状 → 调查 → 报告） | — | 结构化排障 Skill |

**分类标签写入 Skill frontmatter 的 `category` 字段**，governance 扫描时可按分类聚合统计。

**已移除的 2 类及理由**（原始 Anthropic 分类编号保留，故存在跳号）：
- ④ Business Process & Team Automation — standup/ticket 类与项目核心无关
- ⑨ Infrastructure Operations — 暂无运维场景

---

## §3 Skill 组织结构标准

### 3.1 标准目录结构

Skill 是一个文件夹，不是单文件。利用文件夹结构实现渐进披露：

```
.opencode/skills/<skill-name>/
├── SKILL.md              # 核心文件（80-150 行）
│                         # 内容：元指令、主流程、输出格式、Gotchas 段
├── references/           # 渐进披露的详细内容
│   ├── <任意>.md         # 详细清单/示例/约定等 — 文件名自由，语义优先
│   └── ...               # SKILL.md 中必须列出此目录下所有文件及用途
├── scripts/              # 可执行脚本/库（模型可组合调用）
│   └── *.ts / *.sh       # 给模型提供可组合的代码资产
├── assets/               # 模板文件（模型可复制修改）
│   └── <任意>            # 报告模板、配置模板等
└── config.json           # 可选：用户引导式配置（见 §3.1.2）
```

**渐进披露原则**：
- `SKILL.md` 只写模型**每次加载必须知道**的核心内容
- 详细清单、示例、约定放到 `references/` — 模型在需要时 **自行读取**
- **强制**：`SKILL.md` 中必须以列表声明 `references/` 下所有文件及其用途（模型读到声明后才去加载）
- 脚本放到 `scripts/` — 模型不再重建样板代码，专注于组合决策

**强制规则**：
- `SKILL.md` 必须存在，其他目录按需
- `references/` 目录存在时，`SKILL.md` 中必须声明其中的文件清单
- `references/` 内文件名由 Skill 作者自行命名（如 `api-reference.md`、`query-patterns.md`），不强制 `checklists.md` / `examples.md` / `conventions.md`
- 已有单文件 Skill 改造时优先迁移内容到 `references/`，`SKILL.md` 瘦身

### 3.1.1 策略性省略（Don't State the Obvious）

Skill 内容应聚焦在**项目特有的、模型默认不掌握的信息**上。不要教模型已知的通用知识：

| ❌ 应省略（模型已知） | ✅ 应保留（项目特有） |
|---------------------|---------------------|
| TypeScript 泛型语法 | 项目自定义 Branded Type 校验函数 |
| React useState 基本用法 | 项目中 useRef + useCallback 避免 stale closure 的标准模式 |
| RxJS switchMap API 签名 | 项目中 RxJS 订阅清理的标准化位置和时机 |
| Fastify 路由注册方法 | 项目的统一错误响应格式和交易路由安全升级规则 |

**判定标准**：如果一段内容可以在官方文档或入门教程中找到等价表述，就不应出现在 Skill 中。

### 3.1.2 避免过度指令（Avoid Railroading）

Skill 不应硬编码决策树。给模型**上下文信息**而非**行为指令**：

| ❌ 过度指令（Railroading） | ✅ 灵活指引 |
|--------------------------|-----------|
| "如果返回 429 则等 5 秒重试，如果返回 500 则跳过该合约，如果返回 403 则终止扫描" | "瞬态网络错误应重试而非直接失败；单合约错误不应终止整个扫描流程。参考 lesson-003" |
| "先用 switchMap，如果 A 条件满足则改用 mergeMap，如果 B 条件则改用 concatMap" | "项目中 Observable 扁平化策略的选择依据：是否需要取消（switchMap）/ 是否需要并发（mergeMap）/ 是否需要保序（concatMap）" |

**原则**：描述陷阱和原则，给模型推理空间，不要写 if-then-else。

### 3.1.3 运行时数据存储

Skill 可在多次调用间保留状态，提升连续会话的连贯性：

| 存储方式 | 示例场景 | 复杂度 |
|---------|---------|--------|
| 追加日志文件 | `standups.log` 记录每次发出的 standup，下次对比增量 | 低 |
| JSON 配置文件 | `last-scan.json` 记录上次扫描到的时间点和合约列表 | 低 |
| SQLite 数据库 | 持久化治理扫描结果，支持跨会话趋势分析 | 中 |

**存储位置**：优先使用 OpenCode 提供的持久化数据目录（如需确认具体路径，见 [§11 路线图](#11-实施路线图) 中平台适配项）。避免存储在 Skill 目录内（升级时可能被覆盖）。

> **平台适配**：Claude Code 提供 `${CLAUDE_PLUGIN_DATA}` 环境变量。OpenCode 的等价机制待确认，见 §11 路线图第二批。

### 3.2 Frontmatter 规范

```yaml
---
name: <skill-name>                          # kebab-case，与目录名一致
description: <当【触发场景】时使用>            # 面向模型：描述触发时机，非摘要
category: <七分类标签之一>                    # 治理必需
status: draft | active | deprecated
created: <YYYY-MM-DD>
updated: <YYYY-MM-DD>
---
```

**`description` 书写规则**：采用"当 XX 时使用"句式，面向模型的触发决策。

| 反面示例 | 正面示例 |
|---------|---------|
| `"项目进度统计与展示"` | `"当需要展示项目整体进度、变更状态、规范覆盖率时使用"` |
| `"跨技术栈检查 Monorepo 依赖边界合规性、文档-代码结构同步、README 完整性"` | `"当代码变更需要检查依赖边界合规性和文档-代码同步时使用"` |
| `"Use when writing or reviewing error handling code"` (无触发场景) | `"当编写或审查错误处理代码（catch/throw/重试/回调Promise桥接）时使用"` |

**`category` 枚举值**：`library-api-reference` | `product-verification` | `data-fetching-analysis` | `code-scaffolding` | `code-quality-review` | `ci-cd-deployment` | `runbooks`

### 3.3 Gotchas 段（强制 — 目标状态）

> **过渡期说明**：当前部分 Skill 使用 `## 常见陷阱（Red Flags）` / `## 常见遗漏（Red Flags）` 作为等效替代。knowledge-curator 就绪后统一更名为 `## Gotchas`。

每个 Skill 的 `SKILL.md` **必须**包含 `## Gotchas` 段。这是 Skill 中信号密度最高的内容。

**内容来源**：

1. **knowledge-curator 自动推送**：扫描 `knowledge/lessons/` 中 `related_skills` 匹配本 Skill 的 lesson，提取其 `gotcha` 字段 → 写入 `## Gotchas`
2. **从 code-reviewer 反向提取**：审查报告的"常见遗漏" → 提取为 Gotcha
3. **开发者手动添加**：直接在段内新增

**占位规则**：若 Skill 当前无关联 lesson，写 `<!-- 暂无 Gotchas，knowledge-curator 将在相关 lesson 产生后自动填充 -->`。

**示例**：
```markdown
## Gotchas

- Node.js 原生 fetch() 忽略 HTTPS_PROXY 环境变量，需手动实现 HTTP CONNECT 隧道代理（from lesson-001）
- TSDoc 有 `/** */` 块但缺 @returns 标签 → 常见漏报，审查时必须逐标签检查（from code-reviewer 常见遗漏 #3）
```

---

## §4 生命周期管理

> ⚠️ **当前阶段**（Skill < 20）：生命周期仅由 `status` 字段标注，由 CTO 手动推进。时间驱动的自动化治理（stale 检测、自动废弃、冷却期、自动复活）全部推迟到 knowledge-curator 全量模式落地后激活，见 §4.3。

### 4.1 三阶段状态机

```
  draft ──────→ active ──────→ deprecated
    │              │               │
   创建后       frontmatter     CTO 手动标记
   未发布       填写完成       或关联代码
               (含 category/   模块已删除
                status 字段)
```

**当前阶段不做时间驱动判定**。在 Skill 数量少、人工完全了解每个 Skill 状态的团队中，定时器不会比 CTO 的直接判断更准确。

### 4.1.1 ⚠️ 代理指标警示

Anthropic 方案通过 PreToolUse hook 统计 **Skill 被模型实际加载的次数**。当前 OpenCode 无等价机制，暂用"变更引用计数"作为过渡代理指标。注意：

- 此指标**不在当前阶段用于任何自动化判定**（不做 stale 检测，不做 auto-deprecated）
- 它仅作为 governance 报告中的**参考信号**，辅助 CTO 做出 deprecated 决策
- 待 OpenCode 支持 hook 机制后，切换为 Anthropic 方案——基于实际触发次数推进生命周期

**代理指标的已知缺陷**：

| Skill 类型 | 实际使用频率 | 变更引用计数 | 风险 |
|-----------|------------|------------|------|
| Subagent Skill（`code-reviewer`、`arch-guardian`、`security-scanner`、`test-quality`） | 每次变更自动加载 | **0** | 引用计数完全不反映实际使用 |
| 命令映射 Skill（`openspec-propose`、`openspec-apply-change`） | 通过 `/openspec-*` 间接触发 | **0** | 同样 0 引用，但天天在用 |
| Advisory Skill（`error-handling-guide`、`cto-orchestrate`） | 手动按需加载 | 可被 lesson `related_skills` 引用 | 引用计数有一定参考价值 |

### 4.2 各阶段判定标准

| 阶段 | 进入条件 | 主要标志 |
|------|---------|---------|
| **draft** | Skill 文件创建，功能未完成 | 无 `## Gotchas` 段 或 标记 `TODO` |
| **active** | frontmatter（含 `category`/`status`）填写完成 | Gotchas 积累中、SKILL.md 有近期修改 |
| **deprecated** | CTO 手动标记 或 关联代码模块已删除 | 对应 agent 文件不存在 / 被新 Skill 替代 |

### 4.3 未来机制（knowledge-curator 全量模式落地后激活，≥ 20 Skill）

以下时间驱动自动化延后部署，当前阶段仅作为路线图参考：

| 机制 | 触发条件 | 说明 |
|------|---------|------|
| **Stale 警告** | active + 90 天无引用 | WARN 注入 CTO 审查列表，不改变 status |
| **自动废弃** | active + 180 天无引用 | 自动标记 deprecated（advisory skill 需 CTO 确认） |
| **冷却期** | deprecated 后 30 天 | 冷却期内可被复活，期满后移动到 `archive/` |
| **自动复活** | 冷却期内被 agent 重新引用 | status 恢复为 active |
| **Subagent 豁免** | Subagent Skill / 命令映射 Skill | 豁免 stale 和 auto-deprecated 判定 |

**Stale/自动废弃的 Subagent 豁免规则**（激活后生效）：
- Subagent Skill（agent 自动加载）— 判定依据为 agent 文件中是否仍注册该 subagent
- 命令映射 Skill（`/openspec-*` 触发）— 判定依据为 commands 配置中是否仍映射
- Advisory Skill — 正常流程，但 deprecated 判定需 CTO 确认

### 4.4 治理动作

| 阶段 | knowledge-curator 行为 |
|------|----------------------|
| **draft** | 不扫描（避免噪音），不在 governance 报告中出现 |
| **active** | 每次变更后执行轻型模式扫描（文档同步 + 经验捕获） |
| **deprecated** | 等待 CTO 确认后移动到 `archive/` |

---

## §5 知识升格链

### 5.1 四级升格模型

```
  lesson           ──→   pattern         ──→   skill          ──→   agent
  (叙事记录)             (可复用模式)            (可执行能力)         (自动守护)
  
  位置:                  位置:                  位置:               位置:
  knowledge/lessons/     knowledge/patterns/    .opencode/skills/   .opencode/agent/
  
  粒度:                  粒度:                  粒度:               粒度:
  一次具体经验            跨模块验证的模式        封装的工作流         自动运行的智能体
  
  载体:                  载体:                  载体:               载体:
  frontmatter + MD       frontmatter + MD       frontmatter + MD    frontmatter + MD
```

### 5.2 各级判定标准

| 升格 | 触发条件 | 判定依据 | 执行者 |
|------|---------|---------|--------|
| **lesson → pattern** | 同一 `topic` 的 lesson ≥ 2 条 **+ 至少 1 个下游消费者**（Skill 引用 或 代码模块应用） | lesson frontmatter `topic` 字段聚合 + `consumers` 字段验证 | knowledge-curator 自动标记，CTO 确认 |
| **pattern → skill** | pattern 被 ≥ 3 个模块引用 + 有明确的"遇到 X 场景就加载"价值 | lesson `related_skills` 反向引用 + 变更引用频次 | knowledge-curator 建议，CTO 决策，走 `/openspec-propose` |
| **skill → agent** | Skill 触发频率高 + 需要自动执行（非手动加载） | 触发统计 + 自动触发需求 | CTO 判断，走 `/openspec-propose` |

### 5.3 lesson frontmatter 规范

每条 lesson 在 frontmatter 中填写以下字段以支撑升格链：

> **迁移说明**：当前 lesson 使用 `tags`（数组）、`related`（文件路径）、`domain`（中文标签）字段。迁移到新字段的映射关系：
> - `tags[0]` → `topic`（归一化话题标签）
> - 人工提取 → `gotcha`（从 `## 结论/方案` 章节凝练）
> - 人工指定 → `related_skills`（替代 `related` 文件路径）
> - `domain` → 保留，值统一为英文 kebab-case（如 `market-data`）
> 
> 迁移工作列入 [§11 第一批交付物](#第一批治理基础立即)。

```yaml
---
title: "Node.js 原生 fetch 不支持 https_proxy"
topic: "proxy-connection"                          # 归一化话题标签 — 升格链核心字段
gotcha: "Node.js 原生 fetch() 忽略 HTTPS_PROXY 环境变量，需手动实现 HTTP CONNECT 隧道代理"
related_skills: ["error-handling-guide"]           # knowledge-curator 推送目标
domain: "market-data"
lesson_number: 1
created: 2026-06-10
updated: 2026-06-10
---
```

**字段说明**：
- `topic`：归一化标签，同一话题多条 lesson 自动聚合 → 触发 pattern 升格判定
- `gotcha`：1-3 句陷阱警示，knowledge-curator 推送到关联 Skill 的 `## Gotchas` 段
- `related_skills`：关联 Skill 名列表，knowledge-curator 的推送目标和反向引用源

### 5.4 pattern 文件格式

```markdown
---
name: "proxy-connection"
status: active
source_lessons: ["lesson-001", "lesson-002"]
consumers: ["error-handling-guide"]            # 下游消费者列表（Skill 名 或 代码模块路径）
source_modules: ["src/market-interface/", "src/data-storage/sync-engine/"]
created: YYYY-MM-DD
---
# pattern: proxy-connection

> 一句话：Node.js 环境中的网络代理连接需要手动管理，原生 fetch 不自动读取系统代理配置

## 来源 lessons
- [lesson-001](../lessons/lesson-001-node-fetch-proxy.md) — Node 原生 fetch 不走系统代理
- [lesson-002](../lessons/lesson-002-proxy-connection-reuse.md) — 代理连接不复用导致扫描中断

## 模式描述
在 Node.js 环境中发起外部 API 请求时，不能依赖原生 fetch 自动处理代理配置。
需要：① 手动读取 HTTP_PROXY/HTTPS_PROXY 环境变量 ② 实现 HTTP CONNECT 隧道
③ 复用隧道连接避免频繁重建。

## 已知适用模块
- `src/market-interface/` — 行情数据请求均需代理
- `src/data-storage/sync-engine/` — 数据同步同样走外网
```

### 5.5 升格后保留原资产

| 升格路径 | 原资产处理 |
|---------|-----------|
| lesson → pattern | lesson 保留（作为详细参考） |
| pattern → skill | pattern 保留，frontmatter 追加 `superseded_by: <skill-name>` |
| skill → agent | skill 保留，agent 加载该 skill 执行 |

**不删除、不移动，只标记关系。**

### 5.6 Pattern 消费者规则

Pattern 是升格链中最脆弱的中间层——它既非原始经验（lesson），也非可执行能力（skill），而是**抽象规律**。缺乏消费者验证的 pattern 会快速腐化为无人阅读、无人维护、无人引用的"知识垃圾场"。

**升格前置条件**：lesson → pattern 必须满足 **≥ 1 个下游消费者**：

| 消费者类型 | 示例 | 验证方式 |
|-----------|------|---------|
| Skill 引用 | `error-handling-guide` 的 `## Gotchas` 或 `references/` 中明确引用该 pattern | knowledge-curator 扫描 Skill 文件中的 pattern 引用 |
| 代码模块应用 | `src/market-interface/plugins/tickflow/` 中的代码实际遵循了该 pattern | arch-guardian 交叉验证（模块存在 + 代码模式匹配） |

**无消费者 → 不升格**：若 topic ≥ 2 条但无下游消费者，标记 `EVOLUTION_READY` 但**不创建 pattern**。待消费者出现后再执行升格。

**孤儿 Pattern 处置**：已发布的 pattern 若 `consumers` 全部移除（Skill 废弃 / 代码模块删除）：

| 孤儿时长 | 动作 |
|---------|------|
| 发现时 | CRITICAL: orphan-pattern → 注入 CTO 审查列表 |
| 30 天 | 降级回 lesson 状态（保留 frontmatter 中的 `superseded_by` 标记供追溯） |
| 60 天 | 移动到 `knowledge/patterns/archive/` |

这确保了 patterns/ 目录不变成垃圾场——每一个 pattern 都有一个以上的**活着的消费者**为其价值背书。

---

## §6 Skill 废弃与归档

### 6.1 废弃判定条件

| 条件 | 判定方式 | 来源 |
|------|---------|------|
| 关联代码模块已删除 | **自动废弃** | arch-guardian orphan 检测交叉验证 |
| 被新 Skill 替代（功能重叠度 > 70%） | **建议废弃** | knowledge-curator 重复检测 |
| CTO 手动标记 `deprecated` | **手动废弃** | governance 报告操作项 |
| 180 天无引用（未来机制，见 §4.3） | **暂不激活** | knowledge-curator 全量模式落地后启用 |

### 6.2 废弃流程

```
  CTO 标记 deprecated ──→ 移动到 archive/
```

> **简化说明**：当前阶段无冷却期。knowledge-curator 全量模式落地后（≥ 20 Skill）恢复 30 天冷却期 + 自动复活流程，见 §4.3。

### 6.3 归档位置

```
.opencode/skills/archive/<skill-name>/
```

归档目录保持原目录结构，`SKILL.md` frontmatter 追加：

```yaml
---
deprecated_at: <YYYY-MM-DD>
deprecated_reason: <原因>
superseded_by: <替代 Skill 名，如有>
---
```

### 6.4 重复 Skill 检测

knowledge-curator 全量模式下的判定：

| 判定维度 | 方法 | 阈值 |
|---------|------|------|
| description 触发场景相似 | 关键词重合度比较 | 建议人工判断 |
| 操作对象重叠 | 检查 `related_skills` 反向引用交叉 | 重叠度 > 70% → WARN |
| 分类 + domain 重叠 | 同一分类 + 同一领域的 Skill | WARN：建议合并或拆分职责 |

### 6.5 孤儿 Skill 检测

| 判定 | 条件 |
|------|------|
| **孤儿 Skill（advisory 类）** | 无任何 lesson 的 `related_skills` 引用 + 无 agent 加载 + 无变更引用 + 非 draft |
| **孤儿 Skill（subagent 类）** | 对应 agent 文件不存在 或 agent 文件中未注册该 subagent |

区分逻辑：

| Skill 类型 | 存活判定依据 | 孤儿条件 |
|-----------|------------|---------|
| Subagent Skill | agent 文件中是否注册 | agent 文件不存在/未注册 → 孤儿 |
| 命令映射 Skill | commands 配置中是否映射 | 映射关系已移除 → 孤儿 |
| Advisory Skill | lesson `related_skills` + 变更引用 | 引用计数 = 0 + 非 draft → 孤儿 |

孤儿 Skill → governance 报告 `CRITICAL: orphan`。冷却期 30 天后仍为孤儿 → 自动标记 deprecated。

---

## §7 Skill 验证

### 7.1 验证维度

| 维度 | 核心问题 | 检测方式 |
|------|---------|---------|
| **触发准确性** | description 描述的触发条件与实际触发场景匹配吗？ | 人工审查 + 触发统计 |
| **内容有效性** | Skill 内容是否仍适用当前项目？ | governance 全量扫描 + arch-guardian 交叉检查 |
| **Gotcha 新鲜度** | Gotchas 是否反映最近的踩坑？ | 检查关联 lesson 的 `updated` 时间 vs Gotchas 最后更新时间 |
| **引用活跃度** ⚠️ | 被 lesson / change 显式引用的频率（过渡期代理指标，仅 advisory skill 有参考价值） | 反向引用计数。**不适用于 subagent skill 和命令映射 skill** |
| **输出质量改善** | Skill 加载后是否显著减少了模型在对应领域的错误率？ | 对比 Skill 引入前后 code-reviewer 同维度 Critical/Important 项数量变化 |
| **误报率** | (code-reviewer 等) 的 Critical/Important 项是否有合理逃逸？ | code-reviewer 报告的人工反馈追踪 |

### 7.2 验证等级

| 等级 | 含义 | 进入条件 |
|------|------|---------|
| ✅ **已验证** | 至少 1 次变更中被触发，无已知误报 | active 状态 + 被变更引用 ≥ 1 |
| ⚠️ **未验证** | 已发布但无触发记录 | draft/active 下 + 被引用计数 = 0 |
| 🔄 **待重新验证** | 已修改但新版本未经实战 | SKILL.md 有修改 + 修改后无新的触发记录 |

### 7.3 未验证 Skill 的治理动作

| 状态 + 验证等级 | 动作 |
|---------------|------|
| draft + 未验证 | 不告警（正常状态） |
| active + 未验证 | WARN（参考信号）："Skill 创建后未被任何变更引用，建议审查" |

> **未来机制**（≥ 20 Skill 后激活）：active + 90 天无引用 → stale WARN；active + 180 天 → auto-deprecated。见 §4.3。

---

## §8 knowledge-curator 工作流

### 8.1 两种执行模式

| | 轻型模式 | 全量模式 |
|---|---|---|
| **触发时机** | `/openspec-apply-change` 完成后、code-reviewer 通过后 | 每 10 个归档变更 或 手动 `/knowledge-govern` |
| **执行范围** | ① Documentation + ② Experience Capture + ④ Evolution 触发式 | ③ Governance 全量 + ④ Evolution 全量 |
| **输出** | 嵌入 CTO 完工报告 | 独立 governance 报告 |

### 8.2 轻型模式（每次变更后）

```
输入: changeName, modifiedFiles, codeReviewReport
────────────────────────────────────────────────────

步骤 1: Documentation Maintenance（①）
  ├─ README 同步 — 检查受影响的 src/ 子包的 README.md 四要素
  │   (一句话描述 / 快速开始 / API 概览 / 关联文档链接)
  ├─ 架构总览同步 — 判定是否架构级变更，若是则更新 architecture-overview.md
  └─ 记录: [已更新 / 已创建 / 无需变更]

步骤 2: Experience Capture（②）
  ├─ lesson 判定 — 是否值得记录？
  │   (非显而易见的根因 / 新发现的最佳实践 / 影响面大的设计决策)
  │   └─ 是 → 创建 knowledge/lessons/lesson-NNN.md
  │        → frontmatter 填写 topic, gotcha, related_skills 字段
  ├─ Gotcha 提取 — 从 codeReviewReport 的"常见遗漏"段提取
  │   └─ 是 → 写入对应 lesson 的 gotcha 字段
  └─ 记录: [已记录 lesson-NNN / 无需记录]

步骤 3: 知识层同步
  ├─ knowledge/meta/change-index.md — 判定架构级变更
  ├─ knowledge/bugs/pattern-index.md — Bug 修复模式记录
  ├─ knowledge/INDEX.md + domains/ — spec / 领域条目更新
  └─ 记录: [已追加 / 无需变更]

步骤 4: Evolution 触发式检查（④ 轻型）
  ├─ 扫描新 lesson 的 topic → 同一 topic 已有 2+ lesson？
  │   └─ 是 → 标记 EVOLUTION_READY，建议升格为 pattern
  ├─ 检查新 lesson 的 related_skills → 对应 Skill Gotchas 需更新？
  │   └─ 是 → 推送 gotcha 到 Skill 的 ## Gotchas 段
  └─ 记录: [升格建议 / 无需操作]

步骤 5: Skill 质量审查（⑤ 🆕）
  ├─ 识别受影响 Skill — 从 modifiedFiles 中提取 .opencode/skills/<name>/ 路径
  │   └─ 若本次变更不涉及 Skill 文件 → 跳过
  ├─ 加载 skill-reviewer skill
  ├─ 执行 §A 机械规则 (A1~A7)
  ├─ 执行 §B 审查原则 (B1~B4)
  └─ 记录: [审查 N 个 Skill / CRITICAL M 项 / WARN K 项 / 跳过]

步骤 6: 输出轻型报告
  └─ 嵌入 CTO 完工报告的 "Knowledge Curator" 段落
```

### 8.3 全量模式（周期/手动）

```
输入: （无，全量扫描所有知识资产）
────────────────────────────────────────────────────

步骤 1: 资产盘点
  ├─ 扫描 .opencode/skills/ — Skill 数量、分类、状态分布
  ├─ 扫描 knowledge/lessons/ — lesson 数量、topic 分布、Gotcha 覆盖率
  ├─ 扫描 knowledge/patterns/ — pattern 数量、来源 lesson
  └─ 输出: 资产快照

步骤 2: 重复检测
  ├─ 对比所有 Skill 的 description 触发场景关键词
  ├─ 对比 related_skills 反向引用交叉
  └─ 输出: 重叠度 > 70% 的 Skill 对

步骤 3: 孤儿检测
  ├─ 检查每个 Skill 的引用链路（lesson.related_skills + agent 加载 + 变更引用）
  └─ 输出: 引用计数 = 0 且非 draft 的 Skill

步骤 4: 未验证检测
  ├─ 检查 active 状态 + 被引用计数 = 0
  └─ 输出: 创建后 30 天无触发的 Skill

步骤 5: Gotcha 新鲜度检查
  ├─ 对比 Skill ## Gotchas 更新时间 vs 关联 lesson 的 updated 时间
  └─ 输出: Gotcha 落后于最新关联 lesson 的 Skill

步骤 6: Stale 检测 + 生命周期推进（≥ 20 Skill 后激活，见 §4.3）
  ├─ active 状态 + 90 天无引用 → 发出 stale WARN
  ├─ active 状态 + 180 天无引用 → 自动标记 deprecated
  └─ 按 §4.2 判定标准逐 Skill 检查并推进状态

步骤 7: 升格候选评估
  ├─ lesson→pattern: 按 topic 聚合，≥ 2 条 + 检测下游消费者（Skill 引用 或 代码模块）
  │   └─ 无消费者 → 标记 EVOLUTION_READY 但不创建 pattern
  ├─ pattern→skill: 按被引用模块数 ≥ 3 标记
  ├─ skill→agent: 按触发频率 + 自动执行需求标记
  └─ 输出: EVOLUTION_READY 列表

步骤 8: 输出全量治理报告
  └─ 按 §9 格式生成独立报告
```

---

## §9 Governance 报告规范

### 9.1 报告结构

参考 arch-guardian 的成熟报告格式，knowledge-curator 全量模式输出：

```markdown
## 📊 知识体系治理报告

**扫描时间**: <YYYY-MM-DD HH:mm>
**知识资产概要**: N Skills / N Patterns / N Lessons / N Domains / N ADRs

---

### CRITICAL (N 项) — 必须处理

| 类型 | 目标 | 说明 |
|------|------|------|
| orphan-skill | <skill-name> | 对应 agent 文件不存在/未注册（subagent），或无任何引用（advisory） |
| orphan-pattern | <pattern-name> | `consumers` 字段为空 — 无 Skill 引用也无代码模块应用 |
| stale-gotchas | <skill-name> | 关联 2 条 lesson 已更新但 Gotchas 未同步 |

### WARN (N 项) — 建议处理

| 类型 | 目标 | 说明 |
|------|------|------|
| duplicate | <skill-a> / <skill-b> | 触发场景重叠度 > 65% |
| unverified | <skill-name> | 创建后未在任何变更中被触发 |
| missing-gotchas | <skill-name> | 仅有占位注释，无实际内容 |

### EVOLUTION_READY (N 项) — 升格候选

| 来源 | 目标层级 | 触发原因 |
|------|---------|---------|
| lesson-001 + lesson-002 | pattern (<topic>) | topic 命中 2+ lesson + 下游消费者就绪 |
| pattern/<name> | skill | 被 ≥ 3 个模块引用 |

### LIFECYCLE (N 项) — 生命周期概览

| 状态 | 数量 | Skill 名称 |
|------|------|-----------|
| draft | N | ... |
| active | N | ... |
| deprecated | N | ... |

### VERIFICATION (N 项) — 验证状态

| 状态 | 数量 | Skill 名称 |
|------|------|-----------|
| 已验证 | N | ... |
| 未验证 | N | ... |
| 待重新验证 | N | ... |

### STATS — 统计快照

- 经验 → Gotcha 转化率: M/N lessons 有 gotcha 字段
- Gotcha 平均新鲜度: 最新 lesson 产生于 X 天前
- 最久未维护 Skill: <name> (X 天无修改)
- 最多引用 Skill: <name> (被 N 条 lesson 引用)
```

### SKILL_QUALITY (N 项) — Skill 内容质量 🆕

| 级别 | 数量 | 说明 |
|------|------|------|
| CRITICAL | N | 编号跳号 / 引用死链 / 跨 Skill 合约破裂 |
| WARN | N | 内部重复 / 内部矛盾 / Anthropic 合规 / 信息密度 |

### 9.2 审查规则

知识治理系统**报告问题，不阻断创新**。Anthropic 文章的核心经验是：Skill 从几条和一条 Gotcha 起步，在实战使用中自然成长。治理系统的职责是提高问题可见度，而非设置准入门槛。

| 级别 | 行为 |
|------|------|
| **CRITICAL** | 注入 CTO 审查列表（见下方机制）。**不阻断新 Skill 创建，不影响代码变更流程。** |
| **WARN** | 在完工报告中展示，建议处理 |
| **EVOLUTION_READY** | 纯信息，建议 CTO 关注 |

**CRITICAL 审查列表机制**：

当执行 `/openspec-propose` 创建新 Skill 时，knowledge-curator 自动将当前所有 CRITICAL 项注入提案上下文：

```
提案: 新增 rxjs-best-practices skill
──────────────────────────────────
当前知识体系 CRITICAL 项 (2):
  ⚠️ stale-gotchas: error-handling-guide — 关联 2 条 lesson 已更新但 Gotchas 未同步
  ⚠️ orphan-skill: cto-progress — 无任何引用

建议: 本次新 Skill 与上述 CRITICAL 项无直接关联，可继续推进。
      建议在本次变更完成后安排修复 error-handling-guide 的 Gotchas。
```

**CTO 的决策空间**：
- 继续推进（无关联）→ 新 Skill 正常创建
- 顺带修复（有关联）→ 将 CRITICAL 项纳入本次变更的 tasks
- 记录延迟（有关联但优先级低）→ 在 CRITICAL 项下追加备注

**设计理由**：知识治理不应成为创新的瓶颈。代码质量的阻断由 code-reviewer 负责；知识体系的健康度通过可见性 + CTO 判断来维护，而非硬阻断。

---

## §10 与其他治理体系的边界

### 10.1 五层治理矩阵

| 治理维度 | 守护者 | 守护对象 | 频率 |
|---------|--------|---------|------|
| 代码架构 | arch-guardian | 依赖边界、文档-代码结构同步 | 每次变更 |
| 代码质量 | code-reviewer | TSDoc、类型安全、错误处理、性能、风格 | 每次变更 |
| 测试质量 | test-quality | 边界覆盖、flaky 风险、断言质量 | 每次变更 |
| 安全 | security-scanner | 凭证泄露、注入风险、敏感日志 | 每次变更 |
| **知识体系** | **knowledge-curator** | **Skill 生命周期、Gotcha 新鲜度、升格链** | **轻型每次变更 + 全量周期性** |
| **Skill 质量** | **skill-reviewer (skill)** | **编号连续性、内部一致性、跨 Skill 合约、Anthropic 合规** | **轻型每次变更 + 全量周期性** |

### 10.2 不重叠原则

knowledge-curator **不**检查代码质量（code-reviewer 的职责）、**不**检查依赖边界（arch-guardian 的职责）、**不**检查安全问题（security-scanner 的职责）。

它只检查"组织知识资产"的健康度 — 防止知识体系的熵增。

### 10.3 Agent 间协作数据流

```
                     CTO agent
                        │
      ┌─────────────────┼──────────────────┐
      │ 每次变更后        │                  │
      ▼                  │                  ▼
轻型模式                  │              全量模式
┌──────────┐              │             ┌──────────┐
│knowledge-│              │             │knowledge-│
│curator   │              │             │curator   │
└────┬─────┘              │             └────┬─────┘
     │                    │                  │
     │ Gotcha 推送         │                  │ governance
     ▼                    │                  │ 报告
┌──────────┐              │             ┌──────────┐
│  Skills  │              │             │   CTO    │
│Gotchas段 │              │             │  审查    │
└──────────┘              │             └──────────┘
     ▲                    │
     │ 常见遗漏             │
     │                    │
code-reviewer    arch-guardian
(提供审查模式)    (提供 orphan 信息)
```

### 10.4 命令接口

| 命令 | 触发 | 效果 | 状态 |
|------|------|------|------|
| `/knowledge-govern` | 手动触发全量模式 | 输出 governance 报告 | 🆕 规划中 |
| `/knowledge-govern --light <change-name>` | CTO 在变更后自动调用 | 输出轻型报告，嵌入完工报告 | 🆕 规划中 |
| `/knowledge-govern --check <skill-name>` | 手动检查单个 Skill | 输出该 Skill 的详细健康报告 | 🆕 规划中 |

### 10.5 与 OpenSpec 工作流集成

```
/openspec-propose
     │
     ▼
/openspec-apply-change ──┬── 每任务后 → security-scanner
              ├── 每任务后 → arch-guardian
              ├── 全部完成 → code-reviewer
              ├── 全部完成 → knowledge-curator (轻型)   ← 🆕
              └── 全部完成 → test-quality
     │
     ▼
/openspec-archive-change ──┬── 归档后 → 计数器 +1
                └── 每 10 个归档 → knowledge-curator (全量)  ← 🆕
```

---

## §11 实施路线图

### 第一批：治理基础 ✅ 已完成（2026-06-18）

| 交付物 | 说明 | 完成情况 |
|--------|------|---------|
| 本文档定稿 | `openspec/specs/global/skill-governance.md` 发布 | ✅ 已发布 |
| docs-curator → knowledge-curator 改名 | agent + skill 文件改名 + 职责扩展（合并文档同步 + 经验捕获 + 轻型治理） | ✅ 已重命名（变更 `skill-governance-batch1`） |
| lesson frontmatter 升级 | 13 条现有 lesson 追加 `topic` / `gotcha` / `related_skills` 字段 | ✅ 13/13 已完成 |
| Skill frontmatter 补全 | 所有 13 个 Skill 增加 `category` / `status` / `created` / `updated` 字段 | ✅ 13/13 已完成 |
| `## Gotchas` 段补全 | 所有 Skill 增加 `## Gotchas` 段（初期可为占位注释） | ✅ 13/13 覆盖（8 标准名 + 5 等效段，等效段重命名推迟到 knowledge-curator 轻型模式落地） |
| `description` 格式修正 | `arch-guardian` / `cto-progress` 等摘要式 description 统一为"当 XX 时使用"格式 | ✅ 3/3 摘要式已修正（其余 10 个本已是触发句式） |
| ai-coding-capability.md 更新 | 反映 knowledge-curator 改名、新增 skill-governance 引用 | ✅ 已同步 |

### 第二批：自动化扫描 ✅ 已完成（2026-06-18）

| 交付物 | 说明 | 完成情况 |
|--------|------|---------|
| knowledge-curator 轻型模式 | 实现 §8.2 的 5 步工作流（含 stale 检测） | ✅ 已实现（变更 `skill-governance-batch2`）：新增步骤 4（Topic 聚合 + Gotcha 推送 + Stale 检测），等效段统一重命名 |
| Skill 文件夹化试点 | `code-reviewer` + `arch-guardian` 先行改造为标准目录结构（`references/` + `scripts/` 按需） | ✅ 已完成：`code-reviewer`(255→148行) + `arch-guardian`(157→100行)，提取 5 个 `references/` 文件 |
| OpenCode 平台适配确认 | 确认持久化数据目录和触发统计 hook 机制 | ✅ 已调研：持久化路径=`~/.local/share/opencode/`(XDG_DATA_HOME)；**PreToolUse hook 不存在**，保持代理指标方案 |

> **调研结论**：OpenCode 使用 XDG 标准（`~/.local/share/opencode/`）作为持久化数据目录，可通过 `XDG_DATA_HOME` 自定义，project 数据在 `<data>/project/<slug>/storage/`。Skill 加载通过 `skill` 工具按需触发，**无 PreToolUse hook 等价机制**——Skill 触发统计在当前 OpenCode 版本中不可用，继续使用变更引用计数作为代理指标，待未来版本支持后切换。

### 第三批：完整闭环（≥ 20 Skill 后触发）

| 交付物 | 说明 |
|--------|------|
| knowledge-curator 全量模式 | 实现 §8.3 的 8 步工作流 + governance 报告生成 |
| 时间驱动生命周期自动化 | 激活 §4.3 的全部机制：stale 警告、自动废弃（180 天）、冷却期（30 天）、自动复活、Subagent 豁免 |
| 生命周期细分（stable/decaying） | 在三阶段基础上引入 stable 和 decaying 状态 |
| patterns/ 目录建立 | `knowledge/patterns/pattern-index.md` + 首次升格产物 |
| lesson → pattern 自动检测 | knowledge-curator 全量模式的 topic 聚合 + 消费者验证逻辑 |
| Skill 触发统计 | 确认 OpenCode hook 机制后实现触发日志记录 |
| 剩余 Skill 文件夹化 | 所有单文件 Skill 完成目录结构改造 |

---

## §12 维护规则

### 12.1 文档更新触发条件

| 事件 | 需更新章节 |
|------|-----------|
| 新增 Skill 分类 | §2 + frontmatter 枚举 |
| 组织结构标准变更 | §3 |
| 生命周期判定调整 | §4 |
| 升格标准变更 | §5 |
| 废弃/归档规则变更 | §6 |
| 审查规则调整 | §9 |

### 12.2 审查周期

- **每次全量 governance 扫描时**：审视本文档与实际治理实践的一致性
- **新增 Skill 时**：检查是否符合本文档的组织结构标准

### 12.3 与 Anthropic 文章的关系

本文档是 Anthropic "Lessons from Building Claude Code: How We Use Skills" 文章中技能治理理念在本项目中的**适配实现**：

| 文章经验模式 | 本文档对应规则 |
|-------------|--------------|
| Skill 是文件夹 | §3.1 标准目录结构 |
| Gotchas 是高信号内容 | §3.3 强制 Gotchas 段 |
| Description 是给模型的 | §3.2 description 书写规则（"当 XX 时使用"句型） |
| 渐进披露 | §3.1 references/ 子目录 + 文件清单声明 |
| 9 类 Skill 分类 | §2.1 裁剪为 7 类（移除 ④ Business Process、⑨ Infrastructure Operations） |
| 存储脚本与代码 | §3.1 scripts/ 子目录 |
| 记忆与数据存储（持久化） | §5 升格链 + Gotcha 推送（知识层持久化） |
| 运行时数据存储（跨会话记忆） | §3.1.3 追加日志 / JSON / SQLite 存储模式 |
| Don't State the Obvious | §3.1.1 策略性省略 — 不教模型已知的通用知识 |
| Avoid Railroading Claude | §3.1.2 避免过度指令 — 给上下文非决策树 |
| Think through Setup / config.json | §3.1 目录结构中 `config.json` + §3.1.2 灵活指引 |
| Measuring Skills（PreToolUse hook） | §4.1.1 代理指标警示（过渡期，变更引用计数）+ §1 🔮 未来方向（OpenCode 支持 hook 后切换为真实触发统计）。注意：`/knowledge-govern --check` 是健康检查命令，**不是** hook 替代方案 |
| Composing Skills（横向组合） | §5.5 "skill → agent：skill 保留，agent 加载该 skill" + 未来扩展：skill 间引用 |
| On-Demand Hooks（`/careful` 等） | 暂不适用 — OpenCode 无 skill 级 hook 机制。未来若支持，可用于阻断危险操作等场景 |
| 分布式管理（Plugin Marketplace） | 不适用（本项目使用 repo 内 `.opencode/skills/` 分发） |
