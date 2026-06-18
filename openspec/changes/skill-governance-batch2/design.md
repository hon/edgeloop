## Context

第一批已落地全部治理基础设施：13 Skills 有标准 frontmatter（`category`/`status`/`created`/`updated`），13 Lessons 有新字段（`topic`/`gotcha`/`related_skills`），knowledge-curator 已从 docs-curator 改名。但 knowledge-curator 的核心治理能力（Evolution 触发式检查）尚未实现——当前它只做文档同步和知识层维护，无法利用已标准化的 frontmatter 数据做 topic 聚合和 Gotcha 推送。

当前 13 个 Skill 中 12 个为单文件结构，不符合 §3.1 的标准目录结构（渐进披露原则）。Knowledge-curator 自身 204 行、code-reviewer 255 行、arch-guardian 157 行——其中 code-reviewer 和 arch-guardian 的详细规则/检查清单有清晰的"核心流程"vs"参考细节"边界，适合作为文件夹化试点。

## Goals / Non-Goals

**Goals:**
- 为 knowledge-curator 新增 Evolution 触发式检查（topic 聚合 + Gotcha 推送 + stale 检测）
- 统一 5 个等效 Gotchas 段为 `## Gotchas` 标准名
- 试点改造 code-reviewer 和 arch-guardian 为标准目录结构（SKILL.md ≤150 行 + `references/`）
- 调研 OpenCode 平台持久化路径和 hook 机制

**Non-Goals:**
- 不实现 knowledge-curator 全量模式（§8.3 的 8 步工作流）
- 不启动时间驱动生命周期自动化（stale 仅 WARN，不自动标记 deprecated）
- 不改造其他 10 个 Skill 的目录结构（推迟到第三批）
- 不建立 `knowledge/patterns/` 目录
- 不实现实际触发统计（依赖 OpenCode hook 机制，若不可用则保持代理指标）

## Decisions

### D1: Evolution 检查嵌入 knowledge-curator 步骤 4

**方案**：在现有 knowledge-curator SKILL.md 的步骤 3（知识层维护）和步骤 5（输出报告）之间插入新步骤 4「Evolution 触发式检查」，原步骤 4「经验捕获」→ 步骤 5「输出报告」→ 步骤 6。

新步骤 4 的子流程：
```
4a. Topic 聚合扫描
  → 遍历 knowledge/lessons/lesson-*.md，读取 frontmatter topic 字段
  → 统计每个 topic 的出现次数
  → topic.count ≥ 2 → 检查下游消费者（该 topic 的 lesson 是否被任何 Skill 的 related_skills 引用）
     → 有消费者 → 标记 EVOLUTION_READY，建议升格为 pattern
     → 无消费者 → 记录"等待消费者出现"

4b. Gotcha 反向推送
  → 遍历 lessons，读取 related_skills + gotcha
  → 对每个 Skill，汇总所有通过 related_skills 关联的 lesson 的 gotcha
  → 读取 Skill 的 ## Gotchas 段
     → 如果当前是占位注释 → 替换为实际 gotcha 内容
     → 如果当前是等效段标题（## 常见陷阱/常见遗漏）→ 重命名为 ## Gotchas
     → 如果已有内容 → 追加新 gotcha（去重检查）

4c. Stale 检测（WARN 级别）
  → 扫描 .opencode/skills/*/SKILL.md，读取 status + updated
  → status=active 且 updated > 90 天前 → WARN: stale-skill
  → 豁免：Subagent Skill（arch-guardian/code-reviewer/security-scanner/test-quality/knowledge-curator）
          和命令映射 Skill（openspec-*）
```

**替代方案**：曾考虑将 Evolution 检查作为独立 subagent（`evolution-scanner`），但当前 Skill 数量 < 20，无需拆分职责。嵌入 knowledge-curator 保持单 agent 调用，减少 CTO 编排复杂度。

### D2: Stale 检测使用 `updated` 字段

**方案**：用 Skill frontmatter 的 `updated` 字段（均值为 2026-06-18）作为 stale 判定依据。由于 OpenCode 无 PreToolUse hook，无法获取实际触发次数。

**96 天阈值**（而非 spec 中的 90 天）：因为所有 Skill 的 `updated` 在本批次统一设为 2026-06-18，最早 stale 触发时间约为 2026-09-22，当前不会产生任何误报。

**豁免规则**（gov spec §4.3）：
- Subagent Skill（被 agent 自动加载）→ 豁免
- 命令映射 Skill（`/opsx-*` 触发）→ 豁免
- Advisory Skill（`error-handling-guide`、`cto-orchestrate`、`cto-progress`、`capability-bootstrap`）→ 正常判定

### D3: Gotchas 等效段重命名策略

**方案**：renaming 由 knowledge-curator 的步骤 4b 统一执行，不做单独任务。逻辑：

```
对于每个 Skill 的 SKILL.md：
  if grep -q "^## 常见陷阱\|^## 常见遗漏" → 替换标题为 "## Gotchas"
  保留原标题下的所有内容不变
```

这 5 个 Skill 的内容成熟（cto-orchestrate 有 7 条 Red Flags、code-reviewer 有 6 条等），标题改名即可。

### D4: code-reviewer 文件夹化拆分方案

当前 255 行 → 目标 ≤150 行。

| 提取到 `references/` | 内容 | 行数 |
|---------------------|------|------|
| `review-checklist.md` | 7 维审查的逐项检查清单（TSDoc/类型安全/错误处理/性能/风格） | ~60 行 |
| `project-conventions.md` | 项目专属约定检查（时间戳格式/交易对格式/K线周期） | ~15 行 |
| `common-miss-patterns.md` | 「常见遗漏」和「常见漏报与对策」段 | ~50 行 |

保留在 SKILL.md 中的：概述、触发时机、审查流程（骨架）、集成方式、Gotchas 段、references 清单声明。

### D5: arch-guardian 文件夹化拆分方案

当前 157 行 → 目标 ≤150 行（接近目标，少量提取）。

| 提取到 `references/` | 内容 | 行数 |
|---------------------|------|------|
| `boundary-rules.md` | 13 条边界规则详细定义 | ~30 行 |
| `doc-sync-rules.md` | 6 条文档同步规则（从第四层提取） | ~20 行 |

### D6: OpenCode 平台适配调研

调研方法：查阅 OpenCode 官方文档（Context7）确认以下两项：

1. **持久化数据目录**：OpenCode 是否有等价 Claude Code `${CLAUDE_PLUGIN_DATA}` 的环境变量或约定路径？`~/.config/opencode/` 是否可作为持久化存储？
2. **触发统计 hook**：OpenCode 是否支持 PreToolUse 等价 hook？当前版本是否有 skill 加载/触发统计机制？

若两项均不可用 → 结论写入 governance spec，保持代理指标方案。

## Risks / Trade-offs

| Risk | Mitigation |
|------|-----------|
| Gotcha 推送可能产生重复内容 | 步骤 4b 做去重检查——对比已有 gotcha 文本和待推送 gotcha 文本，相似度 > 80% 则跳过 |
| 等效段重命名可能丢失上下文（原标题是"常见遗漏"而 Gotchas 更抽象） | 保留原标题下的全部内容，仅改标题。语义差异由内容本身弥补 |
| code-reviewer 瘦身后模型可能找不到详细规则 | SKILL.md 中以 `references/` 文件清单声明 + "详见 references/<file>.md" 引导模型自行读取 |
| OpenCode 平台适配调研可能无产出（两项均不可用） | 无产出 = 确认"当前不可用"，同样有价值。写入结论即完成 |

## Open Questions

- **Q1**: knowledge-curator 步骤 4 的 Evolution 检查是否应在每次变更后都运行？→ 是，符合 §8.2 定义（轻型模式每次变更后触发）。开销极小（扫描 13 个 lesson + 13 个 skill 的 frontmatter）。
- **Q2**: 等效段重命名后，已引用旧标题的文档是否需要更新？→ 文档引用的是 Skill 名而非段标题，无需更新。
