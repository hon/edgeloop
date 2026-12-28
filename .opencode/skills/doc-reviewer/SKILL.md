---
name: doc-reviewer
description: 文档评审守门员。当需要评审 ADR、OpenSpec 规范（spec）、实现排期（implementation plan）、设计文档，且评审结论会直接驱动后续开发时使用。核心铁律：评审前必须先对项目和代码库做一次深潜，绝不在真空里评审文档。
category: doc-quality-review
status: active
created: 2026-07-16
updated: 2026-12-28
---

# 文档评审守门员

## 概述

对**设计/规划类文档**（ADR、OpenSpec spec、实现排期、设计文档）执行系统化评审。核心原则只有一条，也是本 skill 存在的唯一理由：

> **先深潜、后评审。文档评审的铁律是无真空评审。**

今天（lesson-035）的教训：一份归档方案 ADR 在真空里评审通过了，却完全无视项目里早已存在的 `instruments` 真相源表——结果 DDL 用 `exchange`+`inst_id` 文本列而非 `instruments.id` 外键，还让下层 `sync-engine` 去 import 上层 `live-trading` 的客户端，违反 §5 依赖规则。这类错误**只有先读懂项目才看得出来**，靠读文档本身永远发现不了。

因此本 skill 把「深潜」作为**强制第 0 步**，任何评审动作之前必须先执行。

## 触发时机

- 用户说「文档评审」「review 这份 ADR/规范/排期」「帮我看看这份设计」
- 评审结论将驱动后续 `/openspec-propose`、`/openspec-apply-change` 开发之前
- 新建/大修涉及**数据库、数据流、跨层调用、定时任务**的文档时（高危，最易踩坑）

## 评审流程

### 第 0 步：强制深潜（不可跳过）

在打开待评审文档之前，先建立项目真相视图。最少完成以下三项：

1. **读核心架构文档**
   - `openspec/specs/global/architecture-overview.md` —— 重点 §4.2（数据权威）、§5（依赖/分层规则）、§2.2（服务粒度）。
   - `AGENTS.md` —— 时间戳/交易对/K线周期格式、命名规约、文档规范。

2. **grep 既有规范表（最关键，今天漏掉的就是它）**
   ```bash
   # 找已有的「真相源」数据表：任何新表设计都先问「项目里是不是已经有 canonical 表了」
   grep -rniE "create table" src/**/migrations/ openspec/specs/ --include=*.sql --include=*.md
   grep -rniE "references |foreign key|fk →" src/**/migrations/ --include=*.sql
   ```
   若新文档设计了某实体（如 instrument/symbol/account），先确认是否已有表可复用为 FK 目标，而非自建文本/ID 列。

3. **codegraph 摸数据通路**
   ```
   codegraph_explore: "<文档涉及的核心实体/数据流，如 trade fills / orders 在 sync-engine 与 trading-engine 之间的流向>"
   ```
   确认：数据谁产生、谁写入、谁消费；分层方向是否符合 §5（上层可 import 下层，反之禁止）。

> 深潜产物 = 一张「项目既有真相清单」（已有表/既有规范/分层约束）。评审每一处发现都要对照它。

### 第 1 步：收集待评审文档上下文

```bash
git diff --stat            # 本次随文档一起改了哪些代码/迁移
```
读取待评审文档全文 + 其引用的关联文档（如 ADR 引用的排期、排期引用的 ADR），确保交叉引用一致。

### 第 2 步：逐维度评审

| # | 维度 | 级别 | 检查要点（对照深潜清单） |
|---|------|------|------------------------|
| 1 | **复用真相源 / 反冗余** | 🔴 Blocker | 新表/新列是否重复了既有 canonical 表？应改为 FK 而非原生文本/ID 列（今天的 K3/I1 + lesson-035） |
| 2 | **分层与依赖** | 🔴 Blocker | 是否让下层 import 上层？是否绕过数据入口权威（`sync-engine`）？触发 arch-guardian 同款检查 |
| 3 | **DDL 自洽** | 🟠 Should | UNIQUE/索引是否冗余或缺失；FK 是否可能悬空（查不到怎么办？明确 upsert 兜底）；命名与现有迁移一致 |
| 4 | **文档间交叉一致** | 🟠 Should | ADR ↔ 排期 ↔ spec 的决策点是否互相矛盾；排期是否真的落实了 ADR 的所有关键决策 |
| 5 | **调度 / 冷启动 / 边界** | 🟡 Nice | 定时任务 vs 一次性；进程崩溃/首跑的冷启动与幂等；拉取窗口与分页上限 |
| 6 | **工作量现实度** | 🟡 Nice | 排期 Phase 粒度是否过大；是否漏了迁移/回滚/测试任务 |

### 第 3 步：输出报告

```
## 文档评审报告

**评审对象：** <ADR-xxx / spec / plan>
**评审时间：** <timestamp>
**深潜依据：** architecture-overview §4.2/§5、migrations 既有表 <list>、codegraph <path>

### 🔴 Blocker（N 项）— 必须修
| 文档:行 | 维度 | 问题 | 建议修法 |
|----------|------|------|----------|

### 🟠 Should（N 项）— 强烈建议修
| 文档:行 | 维度 | 问题 | 建议修法 |
|----------|------|------|----------|

### 🟡 Nice（N 项）— 建议修
| 文档:行 | 维度 | 问题 | 建议修法 |
|----------|------|------|----------|

### 深潜关键发现
- 既有真相源表：<names>
- 被本评审纠正的「真空假设」：<一句话>
```

### 第 4 步：阻断规则

| 结果 | 行为 |
|------|------|
| 存在 🔴 Blocker | **阻断后续开发**，修复并复评后方可进入 `/openspec-propose` |
| 仅 🟠 + 🟡 | 可继续，但要求用户在开工前确认已处理 🟠 |
| 仅 🟡 / 全通过 | 放行 |

## 与兄弟 skill 的关系

- **arch-guardian**：本 skill 的「分层与依赖」维度与其重叠时，直接复用其结论，不重复跑。
- **code-reviewer**：本 skill 评审**文档**（开发前）；code-reviewer 评审**代码**（开发后）。二者是「规划→实现」两端的两道门。
- **knowledge-curator**：当评审发现文档与代码事实长期脱节，提示用 knowledge-curator 同步。

## 项目专属（edgeloop）

- 任何涉及数据库的新文档，评审前**必须**先 grep `migrations/` 与 `openspec/specs/`（第 0 步第 2 项）。这是今天唯一漏掉、却最致命的一步。
- 分层判定以 `architecture-overview.md` §5 为准；数据权威以 §4.2 为准。
- 经验固化：每次因「未深潜」而漏判，补一篇 `knowledge/lessons/lesson-0XX-*.md` 并在 `lesson-index.md` + `knowledge/INDEX.md` 登记。

## Gotchas

- 文档写「复用现有 X 客户端/模块」时，必须 codegraph 确认那条 import 路径不违反分层——今天的 N1 就是这么抓出来的（sync-engine 不能 import live-trading）。
- FK 设计永远追问一句「查不到父行怎么办」，否则 FK 会悬空；今天的 N2(a) 用 upsert 兜底解决。
- 不要只评审单篇文档；ADR 与排期往往互相引用，必须成对评审。
- 新表 DDL 必须放在 `src/data-storage/sync-engine/migrations/` 下并带 `NNN-` 前缀（如 `000-users.sql`）；散落在其它包目录（如 orchestrator 的 `migrations/`）的建表脚本不会被 `Writer.initialize()` / `db:migrate` 扫描，只会在全新数据库上以 `relation "xxx" does not exist` 的外键错误炸掉。（from lesson-049）
