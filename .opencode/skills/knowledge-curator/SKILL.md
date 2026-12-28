---
name: knowledge-curator
description: 当代码变更实施完成后需要同步文档、维护知识层、捕获经验、执行轻型治理扫描时使用
category: code-quality-review
status: active
created: 2026-06-16
updated: 2026-06-22
---

# 知识维护者 Skill

## 概述

在代码变更实施完成、code-reviewer 审查通过后，一站式完成文档同步、知识层维护、经验捕获、Evolution 触发式检查、Gotcha 推送和 post-merge 残留清理扫描。确保项目文档与代码保持同步，让 CTO agent 从文档杂务中解放出来。

## 何时加载

由 CTO agent 在以下时机通过 `Task` 工具调用：
- `/openspec-apply-change` 全部任务完成后
- code-reviewer subagent 返回无阻断问题后
- `/openspec-archive-change` 之前
- **手动触发**：CTO 说「检查文档治理」「扫描 orphan spec」「文档健康检查」时，执行步骤 9

## 输入

- `changeName`：变更名称（如 `skill-governance-batch1`）— 轻型模式必填，手动模式可选
- `modifiedFiles`：变更修改的文件列表 — 轻型模式必填
- `codeReviewReport`：code-reviewer 的结构化报告（可选）
- `mode`：`"light"`（默认，每次变更后）或 `"doc-governance"`（手动文档治理）

## 工作流

按以下顺序执行，每步完成后记录结果。

---

### 步骤 1：README 同步

**目标**：确保所有受变更影响的包的 README.md 包含四个必要元素。

**操作**：

1. 从 `modifiedFiles` 中提取受影响的 `src/` 子包路径。例如：
   - `src/data-storage/sync-engine/sync.service.ts` → 包路径 `src/data-storage/sync-engine/`
   - `src/market-interface/data/local-store.ts` → 包路径 `src/market-interface/data/`
2. 去重后，对每个包路径：
   a. 检查 `README.md` 是否存在
   b. 如果不存在 → **创建**，按下方模板填充
   c. 如果存在 → 检查是否包含以下四要素：
      - 一句话描述（这个包是做什么的）
      - 快速开始示例（几行代码的用法演示）
      - API 概览（导出的主要类/函数/接口）
      - 关联文档链接（对应的 `openspec/specs/` 设计规范）
   d. 缺失任一要素 → **更新** README.md 补充

3. 记录结果：列出每个包路径的 README 状态（已同步 / 已创建 / 已更新 xxx 要素 / 无需变更）

**README 模板**（仅在新创建时使用）：
```markdown
# <包名>

> <一句话描述>

## 快速开始

```typescript
// <几行代码的用法演示>
```

## API 概览

| 导出 | 类型 | 说明 |
|------|------|------|
| `<Name>` | `<Type>` | `<说明>` |

## 关联文档

- [<spec 名>](../openspec/specs/<path>)
```

---

### 步骤 2：架构总览同步

**目标**：判断变更是否属于架构级变更，若是则更新 `openspec/specs/global/architecture-overview.md`。

**判定标准**（满足任一条即为架构级）：

| 特征 | 示例 |
|------|------|
| 新增数据源/适配器 | 新增 Okx/TickFlow/Pytdx 数据源 |
| 新增跨语言通信模式 | Python 子进程集成 |
| 改变分层职责 | 某层新增/移除模块 |
| 新增关键设计决策 | 选型决策影响多个模块 |
| 新增项目级基础设施 | Telemetry、编排层基础 |

**操作**：

1. 对照判定标准，判断当前变更是否命中
2. 若不命中 → 记录"无需变更"，跳到步骤 3
3. 若命中 → 读取 `architecture-overview.md`，找到对应章节更新：
   - 新数据源 → 更新 §3 目录结构中的数据源列表
   - 新模块 → 更新 §2 分层描述或 §3 目录树
   - 新基础设施 → 在对应章节追加说明
4. 记录结果：列出 architecture-overview.md 的具体更新内容

---

### 步骤 3：知识层维护

**目标**：对照 `knowledge-layer.md` §8.4 维护规则，更新 knowledge/ 下的文件。

**操作**：逐项检查以下文件：

#### 3a. `knowledge/meta/change-index.md`

对照 `knowledge-layer.md` §5.3 入选标准，判断当前变更是否属于「架构级变更」：

| 入选 | 不入选 |
|------|--------|
| 确立了新的架构模式 | 纯 Bug 修复 |
| 引入了跨模块的契约或接口 | 小功能添加 |
| 改变了核心数据流向 | 配置调整或约定变更 |
| 建立了项目级基础设施 | 工作流/工具链变更 |
| 产生了跨语言通信模式 | — |

- 若入选 → 在对应领域下追加一行：`| [变更名](../../openspec/changes/<date>-<name>/) | <日期> | <为什么重要> |`
- 若不入选 → 记录"无需变更"

#### 3b. `knowledge/bugs/pattern-index.md`

- 若变更是 Bug 修复 → 判断根因是否属于可复现模式
  - 是 → 在「模式索引」表追加一行 + 展开「模式详情」
  - 否 → 记录"非可复现模式，无需记录"
- 若非 Bug 修复 → 记录"非 Bug 修复，跳过"

#### 3c. `knowledge/lessons/lesson-index.md`

- 回顾变更开发过程，判断是否产生可复用的经验（非显而易见的根因、新发现的最佳实践、环境差异等）
  - 是 → 在「经验索引」表追加一行 + 展开「经验详情」
  - 否 → 记录"无新经验，跳过"

#### 3d. `knowledge/INDEX.md` + `knowledge/domains/`

- 检查是否新增/废弃了 spec → 更新对应领域条目的「核心 Specs」小节
- 检查是否新增了业务域 → 新增领域条目 + `domains/<name>.md`
- 其他情况 → 记录"无需变更"

---

### 步骤 4：Evolution 触发式检查

**目标**：利用已标准化的 frontmatter 数据，自动检测知识升格候选和 Gotcha 新鲜度。

---

#### 4a. Topic 聚合扫描

**操作**：

1. 遍历 `knowledge/lessons/lesson-*.md`，读取每个 lesson 的 frontmatter 字段：
   - `topic`：归一化话题标签
   - `related_skills`：关联 Skill 名列表
   - `gotcha`：陷阱警示

2. 按 `topic` 分组统计：
   - 创建 `Map<topic, { lessons: string[], consumers: string[] }>`
   - `consumers` = 所有 lesson 的 `related_skills` 的并集

3. 对每个 topic：
   - `lessons.length ≥ 2` 且 `consumers.length > 0` → **标记 EVOLUTION_READY**：
     ```
     EVOLUTION_READY: <topic> → pattern candidate
       来源 lessons: <lesson-NNN>, <lesson-NNN>
       下游消费者: <skill-a>, <skill-b>
     ```
   - `lessons.length ≥ 2` 且 `consumers` 为空 → 记录：
     ```
     等待消费者: <topic> 有 2+ lessons 但无下游 Skill 引用
     ```
   - `lessons.length < 2` → 跳过

4. 记录结果：[标记 N 个 EVOLUTION_READY / 无升格候选]

**示例**（基于当前 lesson 数据）：

```
EVOLUTION_READY: proxy-connection → pattern candidate
  来源 lessons: lesson-001, lesson-002
  下游消费者: error-handling-guide

EVOLUTION_READY: build-tooling → pattern candidate
  来源 lessons: lesson-008, lesson-013
  下游消费者: (无，等待消费者引用)
```

---

#### 4b. Gotcha 反向推送

**目标**：将 lesson 的 `gotcha` 字段推送到对应 Skill 的 `## Gotchas` 段。

**操作**：

1. 遍历 lessons，建立 `Map<skillName, gotchaTexts[]>`：
   - 读取 lesson 的 `related_skills` 和 `gotcha`
   - 对每个 `related_skills` 中的 Skill，追加 `{ lessonNumber, gotcha }` 到映射

2. 对每个 Skill：
   a. 读取 `SKILL.md` 的 `## Gotchas` 段（或等效段）
   b. **等效段重命名**：如果段标题为 `## 常见陷阱（Red Flags）` 或 `## 常见遗漏（Red Flags）` → 替换为 `## Gotchas`（保留原标题下所有内容）
   c. **占位替换**：如果 Gotchas 段只有占位注释 `<!-- 暂无 Gotchas...` → 替换为实际 gotcha 列表
   d. **内容追加**：如果已有内容 → 逐条检查待推送 gotcha 是否已存在（文本相似度 > 80% 视为重复）
      - 不重复 → 追加为 `- <gotcha>（from <lesson-NNN>）`
      - 重复 → 跳过

3. 记录结果：列出每个 Skill 的 Gotchas 段变更（已推送 N 条 / 等效段已重命名 / 无需变更）

**示例**（基于当前数据）：

```
error-handling-guide/SKILL.md:
  占位 → 已推送 3 条 gotcha:
  - Node.js 原生 fetch() 忽略 HTTPS_PROXY 环境变量，需手动实现 HTTP CONNECT 隧道代理（from lesson-001）
  - HTTP CONNECT 代理隧道不复用导致频繁 ECONNRESET，扫描中断（from lesson-002）
  - 单合约网络错误不应终止整个扫描流程，单个合约失败应跳过并继续（from lesson-003）
```

---

#### 4c. Stale 检测（WARN 级别）

**目标**：检测长期未维护的 Skill，发出维护提醒。

**操作**：

1. 扫描 `.opencode/skills/*/SKILL.md` 的 frontmatter：
   - 读取 `status` 和 `updated` 字段

2. 对每个 Skill：
   - `status != active` → 跳过
   - **Subagent Skill 豁免**：\`arch-guardian\`、\`code-reviewer\`、\`security-scanner\`、\`test-quality\`、\`knowledge-curator\`、\`skill-reviewer\`（由 knowledge-curator agent 加载，引用计数不反映实际使用） → 跳过（由 agent 自动加载，引用计数不反映实际使用）
   - **命令映射 Skill 豁免**：`openspec-propose`、`openspec-apply-change`、`openspec-archive-change`、`openspec-explore` → 跳过（通过 `/openspec-*` 命令间接触发）
   - **Advisory Skill**：`error-handling-guide`、`cto-orchestrate`、`cto-progress`、`capability-bootstrap` → 正常判定
   - 计算天数：`today - updated`
   - 若 > 90 天 → `WARN: stale-skill <name> — last updated <N> days ago`

3. 记录结果：[无 stale / 发现 N 个 stale]

> **当前状态**：所有 Skill 的 `updated` 日期为 2026-06-18（第一批统一设置），最早 stale 触发约为 2026-09-18。当前不会产生 stale 警告。

---

4. 汇总步骤 4a/b/c 的结果，用于嵌入步骤 8 的报告中。

---

### 步骤 5：Skill 质量审查 🆕

**目标**：检查本次变更涉及的 Skill 是否存在编号混乱、逻辑重复、跨 Skill 合约破裂等问题。

**前置条件**：仅当 `modifiedFiles` 包含 `.opencode/skills/**/SKILL.md` 时触发。否则跳过。

**操作**：

1. 从 `modifiedFiles` 提取受影响 Skill 名称列表：
   - 匹配模式：`.opencode/skills/<name>/SKILL.md`
   - 提取 `<name>` 部分，去重
   - 若无匹配 → 跳过，记录「本次变更不涉及 Skill 文件，跳过质量审查」
2. 通过 Task 工具加载 `skill-reviewer` skill，传入以下参数：
   - `targetSkills`: `<步骤 1 提取的名称列表>`
   - 等待 skill-reviewer 返回结构化审查报告
3. 接收审查报告，提取结果：
   - CRITICAL 项 → 纳入步骤 7 整体报告的「概要」表新增行
   - WARN 项 → 纳入步骤 7 整体报告的「概要」表新增行
   - 在「详情」段追加 Skill 质量审查的变更说明

**跳过条件**：
- 本次变更不涉及任何 `.opencode/skills/` 文件 → 记录「无需审查」

> **设计理由**：质量审查放在 Evolution 之后、经验捕获之前——Evolution 关心「该不该升级」，Quality 关心「写没写对」，两者正交。仅当 Skill 文件被修改时才触发，避免无效扫描。

---

### 步骤 6：post-merge 残留清理扫描 🆕

**前置条件**：此步骤仅在 cto-orchestrate 的「变更后清理」阶段被调用时执行，普通 code-review 完成后不执行。

**目标**：检测变更合并后仓库中残留的过期引用和旧目录。

**操作**：

1. **检查旧目录残留**
   - 从调用方传入的 `movedPaths` 中获取被删除/移动的目录路径列表
   - 对每个路径执行 `ls <path> 2>/dev/null`，若目录仍存在则报告
   - 例：`RESIDUAL_DIR: src/strategy-signal/scanner/ → 含 dist/, node_modules/`

2. **搜索过期引用**
   - 对 `movedPaths` 中每个旧路径，使用 grep 搜索引用：
     ```
     grep -rn "旧路径" --include="*.ts|*.md|*.json|*.yaml|*.js" \
       src/ scripts/ .opencode/skills/ AGENTS.md openspec/specs/ knowledge/ dashboard/
     ```
   - **必须排除** `openspec/changes/archive/`、`node_modules/`、`dist/`
   - 对每个匹配报告：`STALE_REF: <file>:<line> → 内容 <old-path>`

3. **输出清理报告**

   结构化报告包含两类条目：

   - `residual_dirs`：需 `rm -rf` 删除的残留目录列表
   - `stale_refs`：需 `edit` 修正的过期引用清单（含文件、行号、当前内容、建议新路径）

   示例报告格式：
   ```
   ## post-merge 清理扫描
   
   ### 残留目录
   - src/strategy-signal/scanner/ → 含 dist/, node_modules/（建议 rm -rf）
   
   ### 过期引用
   - scripts/phase2-verify.ts:2 → import from '../strategy-signal/scanner/...'（建议改为 '../apps/scanner/...'）
   - .opencode/skills/security-scanner/SKILL.md:205 → 'src/strategy-signal/scanner/'（建议改为 'src/apps/scanner/'）
   ```

4. 跳过 `openspec/changes/archive/` 中的一切文件——历史记录不应修改。

---

### 步骤 7：经验捕获

**目标**：判断是否值得写入 `knowledge/lessons/`。

**操作**：

1. 对照 `knowledge/lessons/lesson-index.md` 的添加规则：

   | 值得记录 | 不必记录 |
   |---------|---------|
   | 修了非显而易见的 bug | 纯语法或拼写修正 |
   | 发现一个模式或技巧 | 单纯配置修正 |
   | 做了影响面大的设计决策 | 改了端口号 |

2. 若值得记录 → 创建 `YYYY-MM-DD-<short-description>.md` 文件，按 experience 模板格式（frontmatter + 上下文/问题/根因/方案）
3. 记录结果

---

### 步骤 8：输出结构化报告

将步骤 1-7 的结果汇总为以下格式，返回给 CTO：

```markdown
## 📚 Knowledge Curator 报告 — `<change-name>`

### 概要

| 检查项 | 结果 |
|--------|------|
| README 同步 | <N 个已更新 / 无需变更> |
| 架构总览同步 | <已更新 / 无需变更> |
| meta/change-index | <已追加 / 无需变更> |
| bugs/pattern-index | <已追加 / 无需变更> |
| lessons/lesson-index | <已追加 / 无需变更> |
| INDEX.md / domains | <已更新 / 无需变更> |
| 经验捕获 | <已记录 / 无需记录> |
| Evolution 检查 | <N 个 EVOLUTION_READY / 无需操作> |
| Gotcha 推送 | <N 个 Skill 已更新 / 无需变更> |
| Stale 检测 | <N 个 stale WARN / 无 stale> |
| Skill 质量审查 | <审查 N 个 Skill / CRITICAL M 项 / WARN K 项 / 跳过> |
| post-merge 清理扫描 | <N 个残留目录 + M 个过期引用 / 跳过（仅 post-merge 阶段执行）> |

### 详情

<!-- 逐项列出已更新的文件路径和一句话变更说明 -->
- `src/data-storage/sync-engine/README.md` — 新增 API 概览条目 `SyncSource`
- `knowledge/meta/change-index.md` — 追加编排与 AI 域关键变更
- （无其他变更）
```

**原则**：
- 概要表用于 CTO 判断"本次是否有文档维护产出"
- 详情表用于嵌入完工报告的「核心交付」或「Knowledge Curator」段落
- 无变更的项目写"无需变更"而非省略，让 CTO 确信已检查而非遗漏

---

### 步骤 9：手动文档治理检查（Spec Orphan 检测）🆕

> **触发方式**：仅 **CTO 手动调用**。不加入轻型模式（每次 /openspec-apply-change 后），不加入步骤 8 的自动报告。
>
> CTO 在需要时通过 Task 工具调用 knowledge-curator，明确指定「执行文档治理检查」。

**目标**：检测 `openspec/specs/` 下已不反映当前代码结构的 orphan spec。

**输入**：
- `openspec/specs/global/doc-governance.md` — 治理政策
- `knowledge/meta/doc-governance-state.json` — 持久化状态

**执行**：

```bash
# 预览模式（不修改状态文件，推荐首次使用）
npx tsx .opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts --dry-run

# 执行模式（持久化状态）
npx tsx .opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts
```

**输出解读**：

| 输出项 | 含义 | CTO 行动 |
|--------|------|---------|
| `🔴 新检出 Orphan (N)` | 主路径和父路径均不存在，首次发现 | 审查是否应标记 deprecated 或更新 spec 路径 |
| `🟡 已有 Orphan (N)` | 之前已检出，持续 orphan 中 | 检查距首次检出天数，≥ 30 天考虑 deprecated |
| `🟢 自动复活 (N)` | 之前 orphan 的路径已恢复 | 确认复活合理，无需操作 |
| `🔶 建议标记 Deprecated` | orphan ≥ 30 天 | CTO 决定：确认废弃 / 更新 spec / 忽略 |
| `📦 待归档` | deprecated ≥ 7 天 | CTO 确认后执行归档 |
| `ℹ️ INFO` | 功能级 spec（父路径存在）或命名跳过 | 无需紧急处理，供了解 |

**决策流程**（详见 `doc-governance.md` §5）：

```
检出 orphan → CTO 审查
  ├─ 「模块已删除，快速废弃」→ 直接标记 deprecated → 7 天冷却 → 归档
  ├─ 「确认废弃」→ 标记 deprecated → 7 天冷却 → 归档
  ├─ 「更新 spec」→ 修改路径引用 → 回退 active
  ├─ 「模块将重建」→ 忽略，下次扫描继续提醒
  └─ 不操作 → 30 天后自动建议 deprecated
```

**示例输出**：

```
📋 Spec Orphan 检测报告
============================================================
扫描日期 : 2026-06-22
Spec 总数: 38
  - Active (含功能级): 33
  - 豁免              : 1
  - 跳过              : 0

🔴 新检出 Orphan (2):
  ⚠️  market-interface--deprecated-source
  ⚠️  apps--old-feature

ℹ️  INFO (24):
  ℹ️  功能级 spec (主路径不存在，回退父路径存在): strategy-signal--strategy-runner--rsi
  ...
============================================================
⚠️  CRITICAL 项合计: 2
```

**与轻型模式的关系**：本文档治理检测**明确不加入**轻型模式（`doc-governance.md` §6.4）。理由是 spec 生命周期变化慢（数月级别），每次 /openspec-apply-change 都扫描成本高且大部分时候无产出。CTO 按需手动触发即可。

---

## Gotchas

<!-- 暂无 Gotchas，knowledge-curator 将在相关 lesson 产生后自动填充 -->
