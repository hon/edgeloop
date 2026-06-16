# Design: add-docs-curator-agent

## Context

CTO agent 当前在 `/opsx-apply` 完成后、`/opsx-archive` 前，亲自动手执行文档同步检查（READEME、architecture-overview、关联文档）和知识层维护（bugs/lessons/change-index/INDEX.md/domains）+ 经验捕获。这些任务都是"检查 + 修改文件"的模式，属于独立的领域工作，而非编排决策。

现有 agent 分工中，arch-guardian 已承担文档-代码同步的 CHECKING（第四层扫描），但它只发现问题不修复。需要新增一个 subagent 来承接 WRITING/UPDATEING 的工作，形成"检查 → 修复"闭环。

## Goals / Non-Goals

**Goals:**
- 创建 `docs-curator` subagent，在 code-reviewer 通过后被 CTO 调用
- 将 CTO 的文档同步检查（步骤 2）和经验捕获+知识层维护（步骤 4）全部移交给 docs-curator
- CTO 完工报告从 12 行减至约 10 行（合并文档相关行）
- docs-curator 输出结构化报告，CTO 可直接嵌入完工报告

**Non-Goals:**
- 不改变 arch-guardian 的 CHECKING 职责（仍由它发现问题）
- 不改变 code-reviewer、security-scanner、test-quality 的工作流
- 不创建新的 command（docs-curator 由 CTO 内部调用，不暴露给用户）

## Decisions

### 决策 1：agent 类型选 subagent 而非 skill

| 方案 | 优点 | 缺点 |
|------|------|------|
| **subagent（选用）** | 独立上下文，CTO 委托后不占用自身 token；可由 CTO 在完工报告中聚合其输出 | 需要额外 agent 定义文件 |
| skill（不选用） | 不需要新 agent | CTO 加载后亲自动手，token 占用大；无法并行执行 |

**选择理由**：文档维护涉及多文件读写 + 领域判断（是否是架构级变更、是否值得记录），有独立的上下文需求。subagent 可以让 CTO 说"你去检查并更新文档，给我报告"然后继续做其他编排工作。

### 决策 2：工作流集成位置在 code-reviewer 之后、archive 之前

```
code-reviewer 完成 → docs-curator 执行 → CTO 聚合报告 → archive
```

**理由**：code-reviewer 可能发现需要修改代码的问题（会触发新一轮 apply），文档维护应在代码最终确定后进行。放在 archive 之前，确保归档时文档已同步。

### 决策 3：Skill 工作流分 5 步

1. **READEME 同步**：遍历变更修改的文件 → 定位受影响包 → 检查 README 四要素（一句话描述/快速开始/API 概览/关联文档）→ 缺失则更新
2. **架构总览同步**：检查变更是否命中架构级变更特征（新增数据源、改变分层职责等）→ 若是则更新 architecture-overview.md
3. **知识层维护**：对照 `knowledge-layer.md` §8.4 逐项检查 → bugs/lessons/change-index/INDEX.md/domains
4. **经验捕获**：回顾开发过程 → 判断是否值得记录 → 写入 `.opencode/experiences/` 或 `knowledge/lessons/`
5. **输出报告**：结构化 DOC_SYNC 段落，含"已更新文件列表"和"无需变更项"，CTO 直接嵌入完工报告

### 决策 4：完工报告模板合并

```diff
- | 📖 **Docs Sync** — README + architecture-overview + N 关联文档 | ... |
- | 🧠 **知识层维护** — bugs / lessons / change-index / INDEX.md | ... |
+ | 📚 **Docs Curator** — 文档同步 + 知识层维护报告 | 见下方详情 |
```

合并后的单行配一个可折叠或引用的详情段落，展示 docs-curator 的具体产出。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| docs-curator 可能遗漏与 CTO 同等的领域判断力（如"这个变更是架构级吗？"） | skill 中提供明确的判定 checklist + 入选标准引用 `knowledge-layer.md` §5.3 |
| 新增 agent 增加系统复杂度 | agent 数量从 5 到 6，增幅 20%。但 CTO 负担减轻 40%，净收益为正 |
| docs-curator 和 arch-guardian 的文档边界模糊 | arch-guardian 的第四层明确只做 CHECKING（发现问题），docs-curator 只做 WRITING（修复问题），输出格式不同，不会混淆 |

## Open Questions

- 无
