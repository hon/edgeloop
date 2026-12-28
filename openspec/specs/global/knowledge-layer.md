# 知识层设计

> 最后更新: 2026-06-16 | 版本: v1.1 | 状态: 提案评审中

---

## 1. 问题定义

### 1.1 痛点

随着项目开发推进，代码和设计文档同步膨胀。AI 在排查 Bug 时面临的核心困境：

```
Bug 出现 → 定位到某个函数 → 看调用链（codegraph_impact）
         → 但不知道这个函数在业务流程中的角色 ← 盲区
         → 不知道上游数据是怎么来的 ← 盲区
         → 不知道修复会破坏哪个隐式假设 ← 盲区
         → "修好一个，弄坏三个"
```

**根本原因**：项目知识分散在三类载体中，彼此孤立：

| 载体 | 内容 | 组织形式 | AI 可用性 |
|------|------|---------|----------|
| `openspec/specs/` | 设计规范、接口契约 | 按模块目录对齐 `src/` 层级 | 需知道 spec 名称才能检索，跨模块关联靠人工 |
| `.opencode/experiences/` | 实战经验、踩坑记录 | 按话题平铺 | 检索靠关键词匹配，缺乏领域语义 |
| 代码本身 | 实现细节 | 按模块分层 | `codegraph_*` 和 `understand` 工具可检索，但不理解设计意图 |

**核心缺口**：缺少一个「语义层」——把同一个业务域的设计文档、代码模块、历史决策、已知陷阱编织在一起，让 AI 能一键获取排查 Bug 所需的**完整上下文**。

### 1.2 与 `understand` 技能生态的关系

| 工具 | 数据源 | 回答的问题 |
|------|--------|-----------|
| `understand` / `codegraph_*` | 代码 AST、调用链、类型 | "代码是怎样的"（code-level what） |
| **knowledge/**（本提案） | specs、ADR、经验、Bug模式 | "系统为什么这样"（design-level why） |

**两者正交互补**：`understand` 专注代码级检索与解释，`knowledge/` 专注设计级索引与关联。叠加使用才能既有广度又有深度。

---

## 2. 设计目标

| 目标 | 含义 |
|------|------|
| **AI 优先** | 索引结构为 AI 上下文加载优化（一次性获取领域全貌），而非人工浏览 |
| **语义聚合** | 同一业务域的 specs、代码、决策、经验聚合在一个视图中 |
| **维护轻量** | 写一次领域文件，后续增量更新条目，不重复已有内容 |
| **与规范层互补** | `specs/` 定义 "怎么做"，`knowledge/` 解释 "为什么这么做" + "在哪里做" |

---

## 3. 与现有层次的关系

```
{project-root}/
├── openspec/
│   ├── specs/       ← 设计规范层：接口契约、行为规格、场景定义
│   │   └── global/  ← 全局/跨模块 spec
│   └── changes/
│       └── archive/ ← 归档变更（proposal + design + tasks）
│                       ↑ knowledge/meta/change-index.md 精选索引
│
├── knowledge/       ← 知识层（本提案）：语义索引 + 设计决策 + Bug 模式 + 经验
│   ├── INDEX.md     ← 领域驱动的语义路口（AI 入口）
│   ├── architecture/← 架构层知识（全局视角）
│   ├── domains/     ← 按业务域聚合的上下文
│   ├── meta/        ← 元索引层（变更映射）
│   ├── decisions/   ← 架构决策记录 (ADR)
│   ├── bugs/        ← Bug 根因模式库
│   └── lessons/     ← 从 .opencode/experiences/ 迁移的经验
│
└── .opencode/
    └── experiences/ ← 原始经验文件 → 将迁移至 knowledge/lessons/
```

**职责边界**：
- `specs/`：定义**接口契约**和**行为规格**——"这个模块应该做什么"
- `openspec/changes/archive/`：记录**每次变更的设计决策与实现历史**（原始记录），由 `knowledge/meta/change-index.md` 做领域→关键变更的精选映射
- `knowledge/`：记录**设计理由**和**领域关联**——"为什么这个模块要这样做"+"它和哪些模块有关"
- `experiences/`：不重复存放于 `knowledge/lessons/` 中

**不纳入 knowledge/ 的内容**：

| 内容 | 理由 |
|------|------|
| `docs/superpowers/plans/` | 中间产物（`writing-plans` 生成），实现完成后已过时。关键设计决策应在发生时提取为 ADR 或更新 spec |
| 纯 Bug 修复变更 | 除非根因属于可复现模式（→ `bugs/`），否则不纳入 `meta/change-index.md` |
| 小功能添加/配置调整变更 | 不产生跨模块的架构影响，不纳入精选索引 |

---

## 4. 知识层架构

### 4.1 信息架构

```
                    ┌─────────────────────┐
                    │   knowledge/INDEX.md │  ← AI 排查 Bug 的语义入口
                    │   领域 → 全貌上下文    │
                    └──────────┬──────────┘
                               │
          ┌────────────────────┼────────────────────┐
          ▼                    ▼                    ▼
   ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
   │ architecture/│    │   domains/   │    │  decisions/  │
   │ 系统架构知识  │    │ 业务域上下文  │    │  架构决策记录  │
   └──────────────┘    └──────────────┘    └──────────────┘
          │                    │                    │
          └────────────────────┼────────────────────┘
                               │
                    ┌──────────┴──────────┐
                    ▼                     ▼
             ┌────────────┐       ┌────────────┐
             │   bugs/    │       │  lessons/  │
             │ Bug模式库  │       │  经验沉淀   │
             └────────────┘       └────────────┘
```

### 4.2 核心概念：领域驱动语义索引

`INDEX.md` 不是传统目录清单，而是一个**按业务域组织的语义路口**。每个领域条目聚合：

```markdown
## 领域：行情数据 (Market Data)

### 核心 Specs
- `market-interface--data--local-data-store.md` — 本地数据存储抽象

### 数据流
交易所 API → sync-engine adapters → DuckDB → LocalDataStore → 消费者

### 关键决策
- [ADR-001](./decisions/ADR-001-duckdb-as-local-store.md) — 为什么选 DuckDB 而非 SQLite

### 已知陷阱
- [lesson-multi-source-timestamp](./lessons/lesson-multi-source-timestamp.md) — 多源数据时间戳对齐
- [BUG-pattern-sync-pagination](./bugs/BUG-pattern-sync-pagination.md) — 分页边界导致数据缺失

### 代码入口
- `src/data-storage/sync-engine/` → 同步引擎
- `src/market-interface/data/` → 数据抽象层
```

---

## 5. 目录结构设计

```
knowledge/
├── INDEX.md                             # 核心：领域驱动的语义路口
│
├── architecture/                        # 架构层知识（全局视角）
│   ├── system-overview.md               # 系统总览摘要（从 architecture-overview 提取要点）
│   ├── dependency-boundaries.md         # 依赖边界规则（模块分层、编译期/运行时依赖）
│   └── event-flows.md                   # 关键事件流（订单状态机、数据同步管道、消息总线）
│
├── domains/                             # 业务域上下文（每个域一个文件）
│   ├── market-data.md                   # 行情数据域
│   ├── strategy-signal.md               # 策略信号域
│   ├── order-execution.md               # 订单执行域
│   ├── orchestration.md                 # 编排与 AI 域
│   └── data-pipeline.md                 # 数据管道域
│
├── meta/                                # 元索引层
│   └── change-index.md                  # 领域→关键变更精选映射（入选标准：架构级变更）
│
├── decisions/                           # 架构决策记录 (ADR)
│   ├── ADR-000-template.md              # ADR 模板
│   └── (adr files by number)            # 按需创建
│
├── bugs/                                # Bug 根因模式库（按模式分类，非 Bug 清单）
│   ├── pattern-index.md                 # Bug 模式索引（模式 → 症状 → 根因 → 修复原则）
│   └── (pattern files)                  # 按需创建
│
└── lessons/                             # 经验沉淀（从 .opencode/experiences/ 迁移）
    ├── lesson-index.md                  # 经验索引（按话题分类）
    └── (lesson files)                   # 按需创建
```

### 5.1 目录设计理由

| 决策 | 理由 |
|------|------|
| 根目录放 `INDEX.md` 而非分散入口 | AI 只需打开一个文件就能看到全部领域的全貌上下文，减少检索跳转 |
| 按业务域而非模块分 `domains/` | 一个 Bug 通常跨多个模块但属同一业务域。如"行情数据延迟"—涉及 sync-engine + market-interface + ws-subscription |
| `decisions/` 独立目录 | ADR 可能跨多个域（如 DuckDB 选择同时影响数据存储和行情读取）。编号规则：`ADR-000` 保留为模板，实际 ADR 从 `ADR-001` 开始顺序编号 |
| `bugs/` 按模式而非按单次修复组织 | 目的是让 AI 识别同类 Bug 模式，而非查阅修复历史 |
| `architecture/` 保留 | 系统总览、依赖边界、事件流是排查所有 Bug 的基础上下文 |
| `meta/` 精选变更索引 | 28+ 个归档变更全量索引会撑爆 AI 上下文。按「入选标准」（§5.3）精选架构级变更建立领域映射 |

### 5.2 域划分逻辑

域划分依据 `architecture-overview.md` 的业务能力边界，而非目录结构：

| 领域 | 涉及的 src 模块 | 涉及的 specs |
|------|----------------|-------------|
| **market-data** 行情数据 | `market-interface/data`, `market-interface/ws-subscription` | `market-interface--*` |
| **strategy-signal** 策略信号 | `strategy-signal/strategy-runner/src/indicators`, `strategy-signal/strategy-runner/src/rules` | `strategy-signal--*` |
| **order-execution** 订单执行 | `trading-engine/` | `trading-engine--*` |
| **data-pipeline** 数据管道 | `data-storage/sync-engine`, `data-storage/local-db` | `data-storage--*` |
| **orchestration** 编排与 AI | `ai-orchestrator/*`, `apps/*` | `apps--*`, `global/ai-orchestrator-foundation` |

### 5.3 `meta/change-index.md` 入选标准

从 `openspec/changes/archive/` 中精选变更纳入 `meta/change-index.md` 的标准：

| 入选 | 不入选 |
|------|--------|
| 确立了新的架构模式（如数据源插件模式、Python 子进程模式） | 纯 Bug 修复（如 `fix-db-schema-data-source`） |
| 引入了跨模块的契约或接口（如 `SyncSource`、`ToolDefinition`） | 小功能添加（如 `enhance-sync-page`） |
| 改变了核心数据流向（如数据管道重构） | 配置调整或约定变更（如 `interval-case-convention`） |
| 建立了项目级基础设施（如 Telemetry、编排层基础） | 工作流/工具链变更（如 `git-workflow-enforcement`） |
| 产生了跨语言通信模式（如 Python 子进程集成） | — |

---

## 6. INDEX.md 设计规范

### 6.1 基本原则

- **INDEX.md 采用嵌入摘要模式**：每个领域条目在 INDEX.md 中直接嵌入该领域的核心 Specs、数据流、代码入口、关键决策、已知陷阱的摘要。AI 只需打开 INDEX.md 一个文件即可获得全部领域的全貌上下文，无需额外跳转。
- **`domains/` 下的领域文件作为补充**：提供 INDEX.md 未包含的详细内容（如关联架构、事件流指向、更长的设计讨论），INDEX.md 中通过相对路径链接到 `./domains/<name>.md` 获取更多细节。
- **每个条目内的链接全部为相对路径**，指向 `./domains/`、`./decisions/`、`./bugs/`、`./lessons/` 中的文件
- **specs 链接**指向 `../openspec/specs/` 中的源文件（保留单点权威），不在 knowledge 中重复 specs 内容
- **代码入口**用 `src/` 路径 + 一句话职责说明，不展开目录树

### 6.2 维护触发条件

| 事件 | 需更新 |
|------|--------|
| 新增业务域（如策略回测域） | INDEX.md 新增领域条目 + `domains/` 新增对应文件 |
| 新增 spec（与某个域相关） | 该领域条目的"核心 Specs"小节追加链接 |
| 新增 ADR | `decisions/` 创建文件 + 涉及领域的条目追加决策链接 |
| 发现新的 Bug 模式 | `bugs/pattern-index.md` 追加模式条目 |
| 新增可复用经验 | `lessons/INDEX.md` 追加条目 |
| 归档了架构级变更 | `meta/change-index.md` 对应领域下追加一行（按入选标准判断） |

---

## 7. 领域文件格式规范

每个 `domains/<name>.md` 文件包含以下章节：

```markdown
# <领域名>

> 一句话定义这个领域做什么

## 核心 Specs
<!-- 链接到 openspec/specs/ 中的相关设计文档 -->

## 数据流
<!-- 描述该领域内关键数据的流动路径 -->

## 代码入口
<!-- 列出主要代码目录和关键入口函数 -->

## 关键设计决策
<!-- 链接到 decisions/ 中的 ADR；若无 ADR 则直接简述设计决策要点 -->

## 已知陷阱
<!-- 链接到 bugs/ 和 lessons/ 中的相关条目 -->

## 相关领域（可选）
<!-- 链接到 INDEX.md 中其他领域条目，说明领域间的数据/事件流关系 -->

## 关联架构（可选）
<!-- 链接到 architecture/ 中的事件流、依赖边界等详细架构文件 -->
```

---

## 8. 维护规则

### 8.1 写一次，增量更新

- `domains/<name>.md` 在域首次定义时完整编写
- 后续只需在对应章节追加条目（specs 链接、ADR 链接、已知陷阱）

### 8.2 不重复规范层内容

`knowledge/` 是索引和理由层，不复制 `specs/` 中的接口契约。如果发现需要补充设计理由，应写入 `decisions/` 中的 ADR。

### 8.3 经验迁移已完成

`.opencode/experiences/` 中的 11 条经验已全部迁移至 `knowledge/lessons/`，原始目录已删除。经验现在以独立文件形式存储（`lesson-NNN-{topic}.md`），`lesson-index.md` 为纯目录索引。每条经验包含完整的上下文、问题、根因分析、解决方案，以及 `domain` 元信息关联到对应领域。

### 8.4 维护责任归属

知识层由 **knowledge-curator agent**（subagent）在 code-reviewer 通过后、归档前自动维护，CTO agent 在会话启动时加载索引：

| 工作流节点 | 负责 agent | 应执行的操作 |
|-----------|-----------|-------------|
| Bug 修复完成后 | knowledge-curator | 判断根因是否属于可复现模式 → 若是，在 `bugs/pattern-index.md` 和对应领域条目中追加 |
| 功能开发产生新经验 | knowledge-curator | 判断是否值得记录 → 若是，写入 `lessons/lesson-index.md` 并关联领域 |
| 架构级变更归档后 | knowledge-curator | 自动检查是否满足 `meta/change-index.md` 入选标准 → 满足则追加条目 |
| 新增业务域 | knowledge-curator | 在 `INDEX.md` 新增领域条目 + `domains/` 新增对应文件 |
| 新增/废弃 spec | knowledge-curator | 更新涉及的领域条目的「核心 Specs」小节 |
| 新增 ADR | knowledge-curator | 在涉及的领域条目追加决策链接 + `decisions/` 创建文件 |
| 会话启动 | CTO | 加载 `knowledge/INDEX.md` 获取全域上下文 |

> **原则**：knowledge-curator agent 在 code-reviewer 通过后自动执行文档同步与知识层维护，CTO agent 在会话启动时加载 INDEX.md 获取上下文。两 agent 分工明确，不重叠。

---

## 9. 集成点

### 9.1 Bug 流程集成（阶段〇）

当 CTO agent 进入 Bug 流程的「阶段一（根因调查）」之前，新增步骤：

```
阶段〇: 入口判定
  ↓
【新增】加载 knowledge/INDEX.md → 根据 Bug 关键词命中领域条目
  ↓
阶段一: 根因调查（systematic-debugging Phase 1）
```

AI 在排查前已获得该领域的完整上下文（specs、设计决策、已知陷阱），减少盲区搜索。

### 9.2 功能流程集成（阶段二）

在功能流程的「阶段二（代码影响分析）」中，补充知识层查询：

```
功能流程阶段二: 代码影响分析
  ├── codegraph_impact <symbol>（已有）
  └──【新增】查询 knowledge/INDEX.md → 确认受影响领域的已知约束和陷阱
```

### 9.3 新成员Onboarding

`knowledge/INDEX.md` 可作为项目知识的总索引，新成员无需在 `openspec/specs/`、`.opencode/experiences/`、代码目录之间跳转。

### 9.4 集成实施说明

> **§9.1 和 §9.2 描述的集成点需要修改 `cto-orchestrate` SKILL.md 的流程定义，属于代码变更范畴，应通过单独的 OpenSpec 变更来实施。** 知识层 spec（本文档）仅定义设计意图，不直接修改技能文件。
>
> 集成变更应覆盖：
> - `cto-orchestrate` Bug 流程：在阶段〇判定后、阶段一之前插入 INDEX.md 加载步骤
> - `cto-orchestrate` 功能流程：在阶段二 `codegraph_impact` 后插入 INDEX.md 查询步骤
> - `AGENTS.md` 会话启动流程：补充 `knowledge/INDEX.md` 的加载指令

---

## 10. 演进路线

| 阶段 | 内容 | 状态 |
|------|------|------|
| **v1（本次）** | 创建完整目录结构 + INDEX.md + architecture/ + 5 个域文件 + meta/change-index.md | ✅ 目录已搭建，spec 评审中 |
| **v1.1** | 按实际 Bug 修复填充 bugs/ 和 lessons/ 内容 + 集成 cto-orchestrate 工作流 | ⬜ 后续 |
| **v1.2** | 经验迁移：`.opencode/experiences/` → `knowledge/lessons/` | ⬜ 后续 |
| **v2** | 与 `understand-domain` 技能联动：domain flow graph 放入 `domains/` | ⬜ 远期 |

---

## 11. 实施行动计划

> 在 v1 目录结构已搭建的基础上，按以下顺序推进。

### 11.1 立即行动 — cto-orchestrate 集成（变更 `integrate-knowledge-layer`） ✅ 已完成

`integrate-knowledge-layer` 变更已实施并归档（`2026-06-16-integrate-knowledge-layer`），`knowledge-curator` agent（原 `docs-curator`）已创建并集成到 cto-orchestrate 工作流中。

| 步骤 | 内容 | 状态 |
|------|------|------|
| `/openspec-propose integrate-knowledge-layer` | 创建变更提案 | ✅ |
| 改动点 1 | Bug 流程新增阶段〇.五「知识层加载」 | ✅ |
| 改动点 2 | 功能流程阶段二新增 INDEX.md 查询 | ✅ |
| 改动点 3 | AGENTS.md 会话启动新增第 5 步 | ✅ |
| 附带修复 | ADR-000-template.md 状态枚举标准化 | ✅ |
| `/openspec-apply-change` + `/openspec-archive-change` | 实施、归档 | ✅ |

### 11.2 随工作流自然积累（v1.1） ✅ 已完成

`integrate-knowledge-layer` 和 `add-docs-curator-agent` 均已完成（knowledge-curator 为 docs-curator 改名并扩展）。knowledge-curator agent 已集成到 cto-orchestrate 工作流中，在 code-reviewer 通过后自动执行文档同步与知识层维护。以下维护操作随日常 Bug/功能工作流自动触发：

| 工作流节点 | 负责 agent | 操作 |
|-----------|-----------|------|
| Bug 修复完成 | knowledge-curator | 判断根因是否属于可复现模式 → 若是，写入 `bugs/pattern-index.md` + 更新对应领域条目的「已知陷阱」 |
| 功能开发产生新经验 | knowledge-curator | 判断是否值得记录 → 若是，写入 `lessons/lesson-index.md` |
| 架构级变更归档后 | knowledge-curator | 检查是否满足 `meta/change-index.md` 入选标准 → 满足则追加条目 |
| 新增业务域或 spec | knowledge-curator | 更新 INDEX.md 和 `domains/` 对应文件 |

> `bugs/pattern-index.md` 为空壳、`meta/change-index.md` 已填充 9 条历史关键变更。内容在首次 Bug/功能流程触发后开始自动积累。

### 11.3 经验迁移（v1.2） ✅ 已完成

11 条经验已从 `.opencode/experiences/` 迁移至 `knowledge/lessons/lesson-index.md`，按 7 个话题分类，每条标注关联领域。

| # | 步骤 | 状态 |
|---|------|------|
| 1 | 按话题分类（网络/代理、扫描/重试、测试、React/Hooks、构建/工具链、架构/模式） | ✅ |
| 2 | 每条经验增加"关联领域"元信息，写入 `lessons/lesson-index.md` | ✅ |
| 3 | `knowledge/INDEX.md` 中 4 个领域条目的「已知陷阱」已更新为实际链接 | ✅ |
| 4 | `.opencode/experiences/INDEX.md` 改为重定向页 | ✅ |
| 5 | `AGENTS.md` 步骤 4 经验加载路径已更新 | ✅ |

> 原始经验文件（`2026-06-*.md`）保留在 `.opencode/experiences/` 作为详细参考。 |

### 11.4 远期增强（v2）

| 项目 | 说明 | 状态 |
|------|------|------|
| ADR 补录 | 回顾 `openspec/changes/archive/` 中的关键决策，补录为正式 ADR | ✅ ADR-001~004 已补录（DuckDB、两层表、Python 子进程、HTTP 过渡策略） |
| 知识层健康检查 | 定期（每 10 次归档）运行：死链检测、领域条目 staleness 检查（> 3 月未更新则标记） | ⬜ 待实现 |
| `understand-domain` 联动 | 将 domain flow graph 存入 `domains/` | ⬜ 待代码成熟 |

---

## 附录 A：与 `ai-coding-capability.md` 的关系

本 spec 填补了 `ai-coding-capability.md` 第 3.3 节「知识层缺口」中未明确的一个核心能力：**语义索引层**。

`ai-coding-capability.md` 当前定义的知识层以经验仓库（`.opencode/experiences/`）为主，本提案新增的 `knowledge/` 是经验层的**上层抽象**——从"离散经验"到"领域语义索引"。
