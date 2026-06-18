## Context

`skill-governance.md`（openspec/specs/global/skill-governance.md）已于 2026-05 定稿发布，定义了 Skill 全生命周期的治理规则。§11 列出了三批实施路线，当前需要完成「第一批：治理基础」的全部 7 项交付物。现状：治理 spec 已发布但所有自动化依赖的基础设施（frontmatter 标准化、Gotchas 段、命名对齐）均未落地，导致第二批自动化扫描和第三批完整闭环无法启动。

当前项目有 13 个 Skill（含 4 个 OpenSpec 标准 Skill）、6 个 Agent、13 条 Lesson。所有 Skill frontmatter 均缺失 `category`/`status`/`created`/`updated` 字段；8/13 Skill 无 `## Gotchas` 段；3/13 Skill 的 `description` 为摘要式；13 条 Lesson 使用旧字段格式（`tags`/`related`/`date`）；`docs-curator` 未按要求改名为 `knowledge-curator`；`ai-coding-capability.md` 中声称改名已完成与实际文件系统不符。

## Goals / Non-Goals

**Goals:**
- 完成 `docs-curator` → `knowledge-curator` 的 agent/skill 重命名及所有交叉引用更新
- 为全部 13 个 Skill 补充 `category`/`status`/`created`/`updated` frontmatter 字段
- 修正 `arch-guardian`、`cto-progress`、`knowledge-curator`（原 docs-curator）3 个 Skill 的 description 格式为"当 XX 时使用"
- 为 8 个缺失 Gotchas 段的 Skill 补全占位注释
- 为 13 条 Lesson 完成 frontmatter 从旧字段到新字段的迁移
- 同步 `ai-coding-capability.md` 与实际文件系统一致
- 更新 `skill-governance.md` §1.1 和 `knowledge-layer.md` 中的引用

**Non-Goals:**
- 不实现第二批自动化扫描（knowledge-curator 轻型/全量模式）
- 不改造 Skill 目录结构（文件夹化 `references/`/`scripts/`/`assets/` 推迟到第二批）
- 不写 Gotchas 的实际内容（仅占位，内容由后续 knowledge-curator 自动推送）
- 不创建 `knowledge/patterns/` 目录
- 不激活时间驱动的生命周期自动化（stale 检测、自动废弃）
- 不修改 OpenSpec 官方维护的 4 个 Skill（`openspec-propose`/`openspec-apply-change`/`openspec-archive-change`/`openspec-explore`）的 frontmatter—它们的格式由 OpenSpec 上游定义，仅补充 `status: active` 和 `created`/`updated`

## Decisions

### D1: 重命名策略 — git mv

agent 文件和 skill 目录的 docs-curator → knowledge-curator 重命名使用 `git mv`，保留 Git 历史追溯。

```bash
git mv .opencode/agent/docs-curator.md .opencode/agent/knowledge-curator.md
git mv .opencode/skills/docs-curator .opencode/skills/knowledge-curator
```

skill SKILL.md 内部的 `name: docs-curator` 字段同步改为 `name: knowledge-curator`。

### D2: Skill `category` 分类策略

按 `skill-governance.md` §2.1 七分类体系，为每个 Skill 分配 `category`：

| Skill | category | 理由 |
|-------|----------|------|
| `error-handling-guide` | `library-api-reference` | §2.1 分类①：库/SDK/框架的正确用法、边界情况 |
| `code-reviewer` | `code-quality-review` | §2.1 分类⑥：代码质量与审查 |
| `security-scanner` | `code-quality-review` | 同上 |
| `arch-guardian` | `code-quality-review` | 同上 |
| `test-quality` | `code-quality-review` | 同上 |
| `cto-orchestrate` | `code-quality-review` | 属于项目流程/质量保障体系 |
| `cto-progress` | `code-quality-review` | 同上 |
| `capability-bootstrap` | `code-scaffolding` | §2.1 分类⑤：代码脚手架与模板生成（agent/skill/command 脚手架） |
| `docs-curator`→`knowledge-curator` | `code-quality-review` | 文档同步 + 知识层维护 + 轻型治理 |
| `openspec-propose` | `code-scaffolding` | 变更脚手架生成 |
| `openspec-apply-change` | `code-scaffolding` | 实现流程脚手架 |
| `openspec-archive-change` | `code-scaffolding` | 归档流程脚手架 |
| `openspec-explore` | `code-scaffolding` | 探索流程脚手架 |

> **替代方案考虑**：曾考虑为 4 个 OpenSpec Skill 创建独立分类或归入 `ci-cd-deployment`，但它们的本质是"工作流脚手架"，更接近 `code-scaffolding`。

### D3: Skill `status` 判定

所有 13 个 Skill 当前均处于可用状态：

| status | Skill | 理由 |
|--------|-------|------|
| `active` | 全部 13 个 | frontmatter 即将补全完成 + 在 CTO 工作流中活跃使用 |

无 `draft` 或 `deprecated` 状态的 Skill。

### D4: Skill `created` / `updated` 日期

- `created`：使用 `git log --diff-filter=A --follow` 查找每个 SKILL.md 的首次提交日期
- `updated`：设为 `2026-06-18`（本次变更实施日期）
- 如 git 历史不可用，`created` 标记为 `unknown`

> 实际执行时统一使用本次实施日期（`2026-06-18`）作为 `updated`，`created` 从 git 历史推导。

### D5: Lesson 字段迁移映射

| 旧字段 | 新字段 | 迁移规则 |
|--------|--------|---------|
| `tags` (数组) | `topic` (单值) | 取 `tags[0]` 归一化为 kebab-case（如 `[network, proxy, ...]` → 人工判断最核心话题 → `"proxy-connection"`） |
| 无 | `gotcha` (1-3句) | 人工从「结论/方案」章节凝练，提取最有警示价值的 1-3 句 |
| `related` (文件路径) | `related_skills` (Skill名) | 人工判断：该经验涉及哪些 Skill 的能力范围 → 映射为 Skill 名列表 |
| `domain` (中文标签) | `domain` (英文) | 映射：`行情数据`→`market-data`，`策略信号`→`strategy-signal`，`数据管道`→`data-pipeline`，`编排与AI`→`orchestration-ai`，`架构总览`→`architecture` |
| `date` | `created` + `updated` | `date` → `created`，`updated` 取原值或本次变更日期 |
| 无 | `lesson_number` | 从文件名提取（`lesson-NNN-*` → `NNN`） |

**移除的旧字段**：`tags`、`related`（路径格式）、`importance`（governance spec 未定义此字段）、`date`

**Example — lesson-001**：
```yaml
# 旧 frontmatter
tags: [network, proxy, fetch, nodejs, dns, okx]
date: 2026-06-08
importance: high
domain: [行情数据]
related: packages/market-data-okx-plugin/src/client.ts, ...types.ts

# 新 frontmatter（旧字段同时移除）
topic: "proxy-connection"
gotcha: "Node.js 原生 fetch() 忽略 HTTPS_PROXY 环境变量，需手动实现 HTTP CONNECT 隧道代理"
related_skills: ["error-handling-guide"]
domain: "market-data"
lesson_number: 1
created: 2026-06-08
updated: 2026-06-18
```

### D6: Lesson `topic` 分配速查表

基于旧 `tags[0]` 与经验主题人工判定：

| Lesson | 旧 tags[0] | 新 topic | 理由 |
|--------|-----------|----------|------|
| 001 | `network` | `proxy-connection` | 核心是代理连接问题 |
| 002 | `network` | `proxy-connection` | 同一话题（连接复用），触发 pattern 升格候选 |
| 003 | `scanner` | `network-retry` | 核心是扫描中网络重试策略 |
| 004 | `testing` | `integration-testing` | 核心是集成测试 vs mock |
| 005 | `react` | `react-testing` | React 19 测试特殊性 |
| 006 | `react` | `react-stale-closure` | stale closure 模式 |
| 007 | `callback` | `error-bridge` | 回调到 Promise 的错误桥接 |
| 008 | `tsup` | `build-tooling` | 构建工具配置问题 |
| 009 | `worktree` | `worktree-safety` | worktree 操作安全性 |
| 010 | `error-handling` | `error-handling-pattern` | 错误处理模式 |
| 011 | `orchestrator` | `orchestrator-design` | 编排层设计决策 |
| 012 | `duckdb` | `duckdb-concurrency` | DuckDB 并发问题 |
| 013 | `tsup` | `build-tooling` | 同一话题（构建工具），与 008 形成 pattern 升格候选 |

### D7: Lesson `related_skills` 分配

基于经验内容与 Skill 能力范围的映射：

| Lesson | related_skills |
|--------|---------------|
| 001 | `["error-handling-guide"]` |
| 002 | `["error-handling-guide"]` |
| 003 | `["error-handling-guide"]` |
| 004 | `["test-quality"]` |
| 005 | `["test-quality"]` |
| 006 | `[]` |
| 007 | `["error-handling-guide"]` |
| 008 | `[]` |
| 009 | `["cto-orchestrate"]` |
| 010 | `["error-handling-guide"]` |
| 011 | `["cto-orchestrate"]` |
| 012 | `["cto-orchestrate"]` |
| 013 | `[]` |

### D8: Gotchas 段策略

对于 8 个缺失 Gotchas 段的 Skill，统一使用 governance spec §3.3 定义的占位格式：

```markdown
## Gotchas

<!-- 暂无 Gotchas，knowledge-curator 将在相关 lesson 产生后自动填充 -->
```

已有等效段（`## 常见陷阱（Red Flags）` / `## 常见遗漏（Red Flags）`）的 5 个 Skill 保持不变，待第后续 knowledge-curator 就绪后统一更名为 `## Gotchas`（列入第二批）。

### D9: 交叉引用更新范围

`docs-curator` → `knowledge-curator` 需要更新的文件：

| 文件 | 更新内容 |
|------|---------|
| `.opencode/agent/cto.md` | 第 13 行 subagent 编排、第 28 行 subagent 表、第 37 行技能列表 |
| `.opencode/skills/cto-orchestrate/SKILL.md` | 所有 `subagent: docs-curator` → `subagent: knowledge-curator`、完工报告中的 Docs Curator 段 |
| `openspec/specs/global/knowledge-layer.md` | §8.4 维护责任归属、§9 所有 docs-curator 引用 |
| `openspec/specs/global/ai-coding-capability.md` | §2.1 Agent 表（文件名路径）、§2.2 Skill 表（文件名路径 + 描述）、§2.5 拓扑图、§3 缺口条目 |
| `openspec/specs/global/skill-governance.md` | §1.1 当前状态描述 |
| `knowledge/lessons/lesson-index.md` | 索引表追加 topic 列 |

## Risks / Trade-offs

| Risk | Mitigation |
|------|-----------|
| Lesson `topic`/`gotcha` 分配可能不准确（人工判定） | governance spec §9.2 允许 CRITICAL 作为可见性报告而非硬阻断；后续 knowledge-curator 可对 topic 聚合做二次校验 |
| `created` 日期依赖 git 历史，首次提交可能不准确 | 使用 `--follow` 追踪重命名历史；对无法推导的标记 `unknown` |
| OpenSpec 4 个 Skill 的 frontmatter 格式由上游维护，修改可能与上游冲突 | 仅追加 `status`/`created`/`updated` 字段，保留其原有 frontmatter 结构和 `license`/`compatibility`/`metadata` 字段 |
| `git mv` 重命名后 CI 可能无法跟踪旧路径引用 | 先更新所有交叉引用再执行 rename，确保无悬空引用 |
| 8 个 Skill 的 Gotchas 段仅有占位注释，短期内无实际价值 | 符合 governance spec §3.3 占位规则；第二批 knowledge-curator 轻型模式将实现自动推送 |

## Open Questions

- **Q1**: OpenSpec 4 个 Skill 是否需要追加 `category`？→ 已决定追加 `code-scaffolding`，与项目 Skill 同等对待
- **Q2**: 本次是否同步更新 `lesson-index.md` 的字段？→ 是，追加 `topic` 列
- **Q3**: `knowledge-curator` Skill 的 `description` 是否需扩展以涵盖轻型治理？→ 是，追加"轻型治理扫描"到描述中
