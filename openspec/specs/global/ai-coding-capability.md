# AI 编程能力体系

> 项目 AI 辅助开发能力的全景文档——当前有什么、还缺什么、演进路线。
> 作为后续新增/调整 agent、skill、command 的决策参考。

## 1. 概述与设计目标

### 1.1 一句话

定义项目在 AI 编程辅助方面武装到什么程度，缺口在哪，怎么补。

> 📋 **配套文档**：[`skill-governance.md`](./skill-governance.md) — 定义 Skill 的治理规则：怎么产生、怎么组织、怎么演化、怎么废弃、怎么验证。本能力文档聚焦**有什么**，治理文档聚焦**怎么管**。

### 1.2 设计原则

| 原则 | 含义 |
|------|------|
| **流程纪律 > 便利** | 不存在"直接改"通道，所有功能/Bug 强制走标准流程 |
| **自动化 > 人工** | 能由 agent 自动检查的（架构边界、安全、测试质量），不依赖人肉审查 |
| **领域知识标准化** | 反复遇到的模式/坑，从 experience 升格为 skill，从会话记忆变成系统能力 |
| **关注点分离** | agent（角色）+ skill（能力）+ command（界面）+ experience（记忆），职责不重叠 |

### 1.3 阅读对象

- 项目成员了解 AI 辅助能力边界
- 新接入 AI 工具的开发者理解工作流
- 后续规划 agent/skill 时的基准参考

---

## 2. 当前能力全景

### 2.1 Agent（智能体）

| Agent | 类型 | 文件 | 职责 | 触发时机 |
|-------|------|------|------|----------|
| **CTO** | primary | `.opencode/agent/cto.md` | 工作流编排（OpenSpec + Superpowers）、项目进度统计 | 每次会话启动、新需求/Bug 到来 |
| **Arch Guardian** | subagent | `.opencode/agent/arch-guardian.md` | 跨技术栈依赖边界 + 文档-代码结构同步（4 层扫描），延缓架构熵增 | 代码变更时（apply 阶段自动触发） |
| **Security Scanner** | subagent | `.opencode/agent/security-scanner.md` | 硬编码凭证、敏感日志、未认证路由、SQL 注入等安全漏洞检测 | `/openspec-apply-change` 每任务完成后自动运行 |
| **Code Reviewer** | subagent | `.opencode/agent/code-reviewer.md` | 聚合安全+架构报告，执行 TSDoc/类型安全/错误处理/性能/风格 7 维审查 | `/openspec-apply-change` 全部任务完成后自动运行 |
| **Test Quality** | subagent | `.opencode/agent/test-quality.md` | 测试边界覆盖/flaky风险/mock质量/断言强度/RxJS规范 5 维评估 + A~F 评分 | `/openspec-apply-change` 全部任务完成后运行，或定期全量扫描 |
| **Knowledge Curator** | subagent | `.opencode/agent/knowledge-curator.md` | 变更后文档同步 + knowledge/ 层维护 + 经验捕获 + 轻型治理扫描，输出结构化维护报告 | code-reviewer 通过后、archive 前由 CTO 自动调用 |

### 2.2 Skill（可加载技能）

> **分类体系**：Skill 按 [`skill-governance.md` §2](./skill-governance.md) 定义的 7 分类标签（`library-api-reference` / `product-verification` / `data-fetching-analysis` / `code-scaffolding` / `code-quality-review` / `ci-cd-deployment` / `runbooks`）归类。每个 Skill 的 `category` 字段写入 frontmatter。

#### 项目定制 Skill

| Skill | 文件 | 职责 | 加载者 |
|-------|------|------|--------|
| **cto-orchestrate** | `skills/cto-orchestrate/SKILL.md` | 所有需求/Bug 的唯一入口，阶段〇判定 + 两条标准流程 | CTO agent |
| **cto-progress** | `skills/cto-progress/SKILL.md` | 项目进度统计，基于 inventory.json | CTO agent |
| **capability-bootstrap** | `skills/capability-bootstrap/SKILL.md` | 引导创建/修改 agent、skill、command：能力文档查阅 → 类型判定 → 文件生成 → OpenSpec 提交流程 | CTO agent（阶段〇判定后） |
| **arch-guardian** | `skills/arch-guardian/SKILL.md` | 四层递进扫描（通用正则 → 专用工具 → 知识图谱 → **文档-代码同步**）+ 13 条边界规则 + 6 条文档同步规则 | Arch Guardian agent |
| **security-scanner** | `skills/security-scanner/SKILL.md` | 6 类安全漏洞扫描（凭证硬编码 / 敏感日志 / 未认证路由 / 环境变量泄露 / SQL注入 / 其他）+ 领域特化规则 | Security Scanner agent |
| **code-reviewer** | `skills/code-reviewer/SKILL.md` | 7 维代码审查（安全聚合 / 架构聚合 / TSDoc / 类型安全 / 错误处理 / 性能 / 风格）+ 项目专属约定检查 | Code Reviewer agent |
| **test-quality** | `skills/test-quality/SKILL.md` | 5 维测试质量评估（边界条件 / Flaky 风险 / Mock 质量 / 断言质量 / RxJS 规范）+ A~F 评分 + 阻断规则 | Test Quality agent |
| **error-handling-guide** | `skills/error-handling-guide/SKILL.md` | 5 章错误处理模式指南（错误类型体系 / 错误传播 / 重试策略 / 回调桥接 / 异步错误处理）+ 决策流程图 | 涉及错误处理代码时加载 |
| **knowledge-curator** | `skills/knowledge-curator/SKILL.md` | 文档同步 + knowledge/ 层维护 + 经验捕获 + 轻型治理扫描 | Knowledge Curator agent |

#### OpenSpec 标准 Skill

| Skill | 文件 | 职责 |
|-------|------|------|
| **openspec-propose** | `skills/openspec-propose/SKILL.md` | 创建变更，一步生成 proposal + design + tasks |
| **openspec-apply-change** | `skills/openspec-apply-change/SKILL.md` | 实施变更任务：worktree 隔离 → TDD → 逐任务验证 |
| **openspec-archive-change** | `skills/openspec-archive-change/SKILL.md` | 归档变更：完整性检查 → delta spec 同步 → 移动归档 |
| **openspec-explore** | `skills/openspec-explore/SKILL.md` | 探索模式：自由思考与代码调研，只思考不实现 |

#### Superpowers 联动 Skill（内置，非项目维护）

| Skill | 用途 | 被谁调用 |
|-------|------|----------|
| `brainstorming` | 需求探索与澄清 | cto-orchestrate（功能流程阶段一） |
| `writing-plans` | 多步骤任务实施计划生成 | cto-orchestrate + openspec-apply-change |
| `test-driven-development` | 红-绿-重构循环 | openspec-apply-change（每个代码任务） |
| `verification-before-completion` | 每步完成后 build + test + lint | openspec-apply-change（每任务后） |
| `using-git-worktrees` | worktree 隔离工作空间 | openspec-apply-change + cto-orchestrate（Bug 流程） |
| `systematic-debugging` | 四阶段系统性调试 | cto-orchestrate（Bug 流程） |
| `requesting-code-review` | 发起代码审查 | cto-orchestrate（功能流程阶段五） |
| `receiving-code-review` | 接收并处理审查反馈 | cto-orchestrate（审查后修复） |

### 2.3 Command（用户界面）

| 命令 | 映射 Skill | 作用 |
|------|-----------|------|
| `/openspec-propose` | openspec-propose | 创建变更提案（proposal + design + tasks） |
| `/openspec-apply-change` | openspec-apply-change | 在隔离 worktree 中逐任务实施变更 |
| `/openspec-archive-change` | openspec-archive-change | 归档变更：同步 spec → 移动到 archive/ |
| `/openspec-explore` | openspec-explore | 进入探索模式（自由思考，不写代码） |
| `/knowledge-govern` 🆕 | knowledge-curator（全量模式） | 手动触发全量知识体系治理扫描，输出 governance 报告（规划中） |
| `/knowledge-govern --light <change-name>` 🆕 | knowledge-curator（轻型模式） | CTO 在变更后自动调用，输出轻型报告嵌入完工报告（规划中） |
| `/knowledge-govern --check <skill-name>` 🆕 | knowledge-curator | 手动检查单个 Skill 的健康状况（规划中） |

### 2.4 知识层

#### 经验仓库（`knowledge/lessons/`）

经验已从 `.opencode/experiences/` 迁移至 `knowledge/lessons/`，以独立文件形式存储（`lesson-NNN-{topic}.md`），每条包含完整上下文、根因分析、解决方案和领域关联。`lesson-index.md` 为纯目录索引。

| 分类 | 经验数 | 涉及领域 |
|------|--------|---------|
| 网络/代理 | 2 | 行情数据 |
| 扫描/重试 | 1 | 策略信号 |
| 测试策略 | 2 | 数据管道、编排与AI |
| React/Hooks | 3 | 编排与AI |
| 构建/工具链 | 2 | 架构总览 |
| 架构/模式 | 1 | 架构总览 |
| 编排/安全 | 1 | 编排与AI |

#### 升格机制

> 详见 [`skill-governance.md` §5 知识升格链](./skill-governance.md) — 定义了 lesson → pattern → skill → agent 四级升格模型、判定标准、消费者规则、升格后资产保留策略。

### 2.5 集成拓扑

```
                         AGENTS.md（全局行为基线）
                              │
   ┌──────────────────────────┼──────────────────────────┐
   ▼                          ▼                          ▼
┌──────┐              ┌──────────────┐           ┌──────────────┐
│ **CTO** │              │ Arch Guardian │           │knowledge/lessons/│
│ agent   │              │  (subagent)   │           │   (经验仓库)      │
└──┬───┘              └──────┬───────┘           └──────────────┘
   │                         │
    ├─ cto-orchestrate        │
    │   ├─ Bug 流程           │
    │   │  ├─ systematic-debugging
    │   │  └─ using-git-worktrees
    │   ├─ 功能流程
    │   │  ├─ brainstorming
    │   │  ├─ codegraph_impact
    │   │  ├─ /openspec-propose ── openspec-propose
    │   │  │                   └─ writing-plans (tasks 格式)
    │   │  ├─ /openspec-apply-change ──── openspec-apply-change
    │   │  │   ├─ using-git-worktrees
    │   │  │   ├─ test-driven-development
    │   │  │   ├─ verification-before-completion
    │   │  │   ├─ arch-guardian ←← 每次变更边界检查
    │   │  │   ├─ security-scanner ←← 每任务后安全检查 (P0 ✅)
     │   │  │   ├─ code-reviewer ←← 全部完成后聚合审查 (P0 ✅)
      │   │  │   ├─ knowledge-curator ←← 全部完成后文档同步+知识层+轻型治理
     │   │  │   └─ test-quality ←← 全部完成后测试质量评估 (P0 ✅)
    │   │  ├─ requesting-code-review
    │   │  └─ /openspec-archive-change ── openspec-archive-change
    │   └─ capability-bootstrap ←← 创建 agent/skill/command 时加载
    │
    └─ cto-progress ── inventory.json
```

**关键数据流**：
- CTO 是唯一入口，通过 `cto-orchestrate` 做阶段〇判定后分发
- 创建 agent/skill/command 时，CTO 加载 `capability-bootstrap` 引导完成能力文档查阅 → 类型判定 → 文件生成 → OpenSpec 提交
- Arch Guardian 在 `/openspec-apply-change` 实施阶段自动运行（4 层扫描：依赖边界 + 文档-代码同步）
- Security Scanner 在 `/openspec-apply-change` 每任务完成后的 `verification-before-completion` 步骤中运行
- Code Reviewer 在 `/openspec-apply-change` 全部任务完成后聚合 security-scanner + arch-guardian 报告，加独立 7 维审查
- Test Quality 在 code-reviewer 之后运行，对变更关联的测试文件执行 5 维质量评估
- Knowledge Curator 在 code-reviewer 通过后运行，执行 README 同步、architecture-overview 检查、knowledge/ 层维护、经验捕获、轻型治理扫描，输出结构化报告
- 经验捕获在 Bug 修复完成或功能归档前统一执行（已整合到 Knowledge Curator 流程中）

---

## 3. 能力缺口分析

### 3.1 质量层缺口（P0 — 安全与质量防线）

#### 3.1.1 `security-scanner` agent（安全扫描器） ✅ 已构建

| 项目 | 内容 |
|------|------|
| **类型** | subagent |
| **状态** | ✅ 已完成 — `agent/security-scanner.md` + `skills/security-scanner/SKILL.md`（2026-06-11） |
| **职责** | 检测代码变更中的安全隐患：API key/私钥硬编码、SQL/NoSQL 注入风险、Fastify 路由未认证参数、敏感日志输出（`console.log` 中的私密数据） |
| **输入** | git diff 变更文件列表 |
| **输出** | 按严重级别（CRITICAL / HIGH / MEDIUM）分类的安全报告 |
| **触发时机** | `/openspec-apply-change` 每任务完成后自动运行；PR 前强制运行 |
| **设计草案** | 加载 `security-scanner` skill → 对变更文件执行 6 类扫描（凭证/日志/路由/环境变量/SQL/其他）→ 领域特化规则（交易路由升级 CRITICAL 等）。CRITICAL 项阻断 apply 继续。 |

#### 3.1.2 `code-reviewer` agent（代码审查守门员） ✅ 已构建

| 项目 | 内容 |
|------|------|
| **类型** | subagent |
| **状态** | ✅ 已完成 — `agent/code-reviewer.md` + `skills/code-reviewer/SKILL.md`（2026-06-11） |
| **职责** | 自动化审查：TSDoc 完整性（所有导出符号）、架构边界合规（聚合 Arch Guardian 输出）、测试覆盖合理性、性能影响评估、代码风格一致性 |
| **输入** | git diff 变更文件 + Arch Guardian 报告 + Security Scanner 报告 |
| **输出** | 结构化审查报告（Critical / Important / Minor 分级），含维度概要表、逐文件维度网格、阻断规则判定 |
| **触发时机** | `/openspec-apply-change` 全部任务完成后自动触发（替代手动 `requesting-code-review`） |
| **设计草案** | 聚合 security-scanner + arch-guardian 报告 → 7 维逐项审查（安全/架构/TSDoc/类型安全/错误处理/性能/风格）→ 项目专属约定检查（时间戳/交易对/K线周期等）→ 输出分级报告。Critical 项阻断合并。 |

#### 3.1.3 `test-quality` agent（测试质量守护者） ✅ 已构建

| 项目 | 内容 |
|------|------|
| **类型** | subagent |
| **状态** | ✅ 已完成 — `agent/test-quality.md` + `skills/test-quality/SKILL.md`（2026-06-11） |
| **职责** | 评估测试质量而非仅"有没有测试"：边界条件覆盖率、flaky test 检测、mock 合理性、断言强度、RxJS subscription 清理验证 |
| **输入** | 变更文件 + 对应测试文件 |
| **输出** | 每文件 A~F 评分 + 维度明细 + 阻断规则判定 |
| **触发时机** | `/openspec-apply-change` 全部任务完成后自动触发；定期全量扫描 |
| **设计草案** | 5 维逐项评估（边界/Flaky/Mock/断言/RxJS）→ 评分（A~F）→ F 级阻断、D 级 ≥3 阻断。等价边界不重复标记，常见误报有对策。 |

### 3.2 运维层缺口（P2 — 运维自动化）

#### 3.2.1 `release-manager` agent（发布管理器）

| 项目 | 内容 |
|------|------|
| **类型** | subagent |
| **职责** | 基于已归档变更自动生成 CHANGELOG、计算语义化版本号（major/minor/patch）、检测 breaking change、生成 release tag 和 release notes |
| **输入** | `openspec/changes/archive/` 中未发布的变更 |
| **输出** | CHANGELOG.md 更新 + 版本号建议 + git tag |
| **触发时机** | 手动通过新命令 `/opsx-release` 触发 |
| **设计草案** | 读取自上次 release 以来的归档变更 → 按类型（feat/fix/break）分组 → 计算版本 bump → 生成 CHANGELOG 条目 → 建议 commit message 格式。 |

#### 3.2.2 `performance-profiler` agent（性能剖析器）

| 项目 | 内容 |
|------|------|
| **类型** | subagent |
| **职责** | 对关键路径（WebSocket 数据流、扫描引擎、信号计算）做性能回归检测：benchmark 对比、RxJS 流内存泄漏检测（未取消的 subscription）、同步阻塞操作识别 |
| **输入** | 变更文件（性能敏感模块） |
| **输出** | 性能回归报告（执行时间对比 / 内存对比）+ 具体优化建议 |
| **触发时机** | 手动触发（性能敏感模块变更时） |
| **设计草案** | 维护关键路径 benchmark 基线 → 变更后运行对比 → 检测 RxJS Observable 中的 subscription 管理 → 识别 `readFileSync` 等同步阻塞调用。 |

### 3.3 知识层缺口（P1 — 领域知识标准化 Skill）

#### 3.3.1 `plugin-scaffold` skill（数据源插件脚手架）

| 项目 | 内容 |
|------|------|
| **类型** | skill |
| **职责** | 通过问答式交互生成新数据源插件的完整目录结构、package.json、基础实现骨架、README 模板，确保遵循 `market-data-{source}-plugin` 命名规范和目录约定 |
| **触发时机** | 用户说"新建一个 XX 数据源插件"时加载 |
| **设计草案** | 问：交易所名称 → 生成 kebab-case 包名 → 创建目录 `src/market-interface/plugins/{source}/` → 生成 package.json（依赖 core-types, market-data 接口）→ 生成骨架代码（实现 DataSourcePlugin 接口）→ 生成 README。 |

#### 3.3.2 `error-handling-guide` skill（错误处理模式指南） ✅ 已构建

| 项目 | 内容 |
|------|------|
| **类型** | skill |
| **状态** | ✅ 已完成 — `skills/error-handling-guide/SKILL.md`（2026-06-11）— 3 条 experiences 升格而成 |
| **职责** | 提供项目级错误处理标准模式：Custom Error Hierarchy、Retry on Transient Error、Structured Callback Error、Promise.allSettled、RxJS catchError 等 9 个模式 |
| **触发时机** | 涉及错误处理的新代码时自动提示加载 |
| **设计草案** | 5 章结构（错误类型/传播/重试/桥接/异步）+ 决策流程图 + 快速参考表 + 关联 3 条原始 experience |

#### 3.3.3 `rxjs-best-practices` skill（RxJS 最佳实践）

| 项目 | 内容 |
|------|------|
| **类型** | skill |
| **职责** | 检查 Observable 的 subscribe/unsubscribe 生命周期、建议正确的 operator 选择（`switchMap` vs `mergeMap` vs `concatMap`）、检测常见反模式（subscribe 内嵌套 subscribe、未处理的 error 回调、takeUntil 位置错误） |
| **触发时机** | 变更涉及 RxJS 代码时加载 |
| **设计草案** | 扫描变更文件中的 RxJS 使用 → 按反模式列表逐项检查 → 对每个问题给出"当前代码 → 为什么要改 → 建议写法"三段式建议。 |

#### 3.3.4 `data-integrity` skill（数据完整性校验）

| 项目 | 内容 |
|------|------|
| **类型** | skill |
| **职责** | 确保跨层数据传递的类型安全：Unix 毫秒时间戳格式、`EXCHANGE:BASE/QUOTE` 交易对格式、Branded K 线周期字符串格式。提供校验工具函数和最佳实践 |
| **触发时机** | 涉及数据类型定义或数据转换时加载 |
| **设计草案** | 提供 branded type 校验函数 → 检查新代码中裸 `string`/`number` 是否应替换为 branded type → 检查数据序列化/反序列化边界是否正确处理格式化。 |

#### 3.3.5 `knowledge-curator` agent（知识维护者） ✅ 已构建

| 项目 | 内容 |
|------|------|
| **类型** | subagent |
| **状态** | ✅ 已完成 — `agent/knowledge-curator.md` + `skills/knowledge-curator/SKILL.md`（2026-06-18，docs-curator 改名并扩展职责，纳入轻型治理扫描） |
| **职责** | 变更实施后一站式同步 README、architecture-overview、knowledge/ 层（bugs/lessons/change-index/INDEX.md/domains），捕获经验，执行轻型治理扫描（stale 检测、Gotcha 新鲜度），输出结构化维护报告 |
| **输入** | 变更名称 + 修改文件列表 + code-reviewer 报告 |
| **输出** | 文档维护报告（含已更新文件清单和无需变更项）+ 轻型治理报告 |
| **触发时机** | code-reviewer 通过后、archive 前由 CTO 自动调用 |
| **设计草案** | 5 步工作流：README 同步 → 架构总览检查 → 知识层维护 → 经验捕获 → 轻型治理扫描。每步有明确的判定标准和操作指令。 |

### 3.4 缺口热力图

```
                审查      测试      安全      发布      性能
当前覆盖       ★★★★★    ★★★★★    ★★★★★    ☆☆☆☆☆    ☆☆☆☆☆
            ↑ 已构建   ↑ 已构建   ↑ 已构建
目标覆盖       ★★★★★    ★★★★★    ★★★★★    ★★★☆☆    ★★★☆☆

                插件      错误      RxJS     数据
                脚手架    处理      实践     完整性
当前覆盖       ☆☆☆☆☆    ★★★★★    ☆☆☆☆☆    ★☆☆☆☆
                     ↑ 已构建 (升格)
目标覆盖       ★★★★☆    ★★★★☆    ★★★★☆    ★★★☆☆
```

---

## 4. 演进路线图

### 4.1 第一梯队（P0 — 安全与质量防线）✅ 全部完成

```
✅ security-scanner ──→ ✅ code-reviewer ──→ ✅ test-quality
                              │                │
                          聚合安全报告      5维评估
                          + 架构报告      A~F评分
                          + 7维审查      阻断规则
```

- **security-scanner ✅**：2026-06-11 — 6 类扫描 + 领域特化规则 + 阻断规则
- **code-reviewer ✅**：2026-06-11 — 7 维审查（聚合安全+架构 + TSDoc/类型安全/错误处理/性能/风格）+ 项目专属约定
- **test-quality ✅**：2026-06-11 — 5 维评估（边界/Flaky/Mock/断言/RxJS）+ A~F 评分 + 等价边界去重

### 4.2 第二梯队（P1 — 领域知识标准化）

优先级：**plugin-scaffold > rxjs-best-practices**（error-handling-guide ✅ 已完成）

- **error-handling-guide ✅**：2026-06-11 已构建 — 3 条 experiences 升格为 5 章 9 模式 + 决策流程图
- **plugin-scaffold 次之**：降低新建数据源插件的门槛和出错率
- **rxjs-best-practices 最后**：RxJS 反模式排查是质量保障的一部分

### 4.3 第三梯队（P2 — 运维自动化）

优先级：**release-manager > data-integrity > performance-profiler**

- **release-manager 优先**：归档已自动化，发布也应该自动化，形成闭环
- **data-integrity 次之**：branded type 校验在交易场景中价值高
- **performance-profiler 最后**：需要先有 benchmark 基线积累，不能一蹴而就

### 4.4 依赖关系

```
                   ┌─────────────────┐
                   │ security-scanner │  ← 独立，无依赖
                   └────────┬────────┘
                            │ 安全报告作为输入
                   ┌────────▼────────┐
                   │  code-reviewer  │  ← 聚合 arch-guardian + security-scanner
                   └────────┬────────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
     ┌────────────┐ ┌────────────┐ ┌──────────────┐
     │test-quality│ │arch-guardian│ │request-code-  │
     │  (独立)    │ │  (已有)    │ │review (已有)  │
     └────────────┘ └────────────┘ └──────────────┘
```

---

## 5. 与 OpenSpec 工作流集成点

### 5.1 当前流程中的 agent 触发点

```
/openspec-propose
     │
     ▼
/openspec-apply-change ──────┬── 每任务完成 → [arch-guardian]（已有）
                  ├── 每任务完成 → [security-scanner]（✅ P0 已构建）
                  ├── 全部完成   → [code-reviewer]（✅ P0 已构建）
                  ├── 全部完成   → [knowledge-curator]（🆕 文档同步 + 知识层维护 + 轻型治理）
                  └── 全部完成   → [test-quality]（✅ P0 已构建）
     │
     ▼
/openspec-archive-change ────┬── 归档后     → [release-manager]（计划新增 P2 — 手动触发）
```

### 5.2 推荐集成方式

| 集成点 | Agent | 方式 |
|--------|-------|------|
| `/openspec-apply-change` 每个任务后 | arch-guardian | 现有集成，保持不变 |
| `/openspec-apply-change` 每个任务后 | security-scanner | 在 verification-before-completion 步骤中插入安全扫描 ✅ |
| `/openspec-apply-change` 全部完成后 | code-reviewer | 在合并到 main 前自动运行 ✅ |
| `/openspec-apply-change` 全部完成后 | knowledge-curator | 在 code-reviewer 通过后自动运行，同步文档 + 维护知识层 + 轻型治理扫描 ✅ |
| `/openspec-apply-change` 全部完成后 | test-quality | 在 code-reviewer 之后运行 ✅ |
| `/openspec-archive-change` 完成后 | release-manager | 新增：通过 `/opsx-release` 手动触发（不自动运行） |

---

## 6. 维护规则

### 6.1 文档更新触发条件

| 事件 | 需更新章节 |
|------|-----------|
| 新增 agent | 2.1 Agent 清单 + 2.5 拓扑图 + 对应缺口章节标记为"已完成" |
| 新增 skill | 2.2 Skill 清单 + 对应缺口章节标记为"已完成" |
| 新增 command | 2.3 Command 清单 + 2.5 拓扑图 |
| 经验升格为 skill | 2.4 知识层统计 + 对应缺口章节 + 2.2 新增 skill 条目 |
| 边界规则变更 | 2.2 arch-guardian skill 描述 |
| 新经验捕获 | 2.4 知识层统计（分类 + 计数） |

### 6.2 审查周期

- **每 10 个归档变更**：审视一次缺口优先级是否需要调整
- **每季度**：全面审视本文档与实际能力的一致性
- **新增技术栈时**：检查是否需要对应补充 agent/skill（如 Rust 代码的 `cargo-audit` 安全扫描）

### 6.3 升格规则（经验 → Skill → Agent）

> 详见 [`skill-governance.md` §5 知识升格链](./skill-governance.md)。升格必须走完整 OpenSpec 流程（`/openspec-propose → apply → archive`），升格后原资产保留。
