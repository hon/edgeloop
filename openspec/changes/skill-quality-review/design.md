## Context

`skill-governance.md`（2026-05 定稿）定义了 Skill 生命周期治理规则，但聚焦于**知识资产健康度**（stale 检测、Gotcha 新鲜度、生命周期推进），不涵盖 Skill 内容的**结构质量**。扫描发现 13 个现有 Skill 中存在编号混乱、逻辑重复、跨 Skill 合约破裂等问题。详见 `docs/superpowers/specs/2026-06-18-skill-quality-review-design.md`。

本设计在现有治理体系中新增「Skill 质量审查」维度，创建原则指南 + 审查 Skill + 集成点的完整机制。

## Goals / Non-Goals

**Goals:**
- 创建 `skill-quality-guide.md` 作为审查标准，分 §A（可自动化 7 规则）和 §B（需判断 4 原则）两层
- 创建 `skill-reviewer` skill 作为审查执行者，由 `knowledge-curator` agent 加载
- 集成到 `knowledge-curator` 轻型模式，不污染现有 Evolution 步骤
- 在 `capability-bootstrap` 创建 Skill 时内建自查，但不设准入关卡（符合 Anthropic "先放行后观察"）
- 同步更新 `skill-governance.md` 的治理矩阵和流程图

**Non-Goals:**
- 不做纯自动化 Linter（逻辑重复和跨 Skill 矛盾需语义理解）
- 不设强制阻断关卡（自查清单仅"已确认"和"待审查"，不设 FAIL）
- 不修改任何 `src/` TypeScript 代码
- 不创建新 Agent（skill-reviewer 是 Skill，由 knowledge-curator agent 加载）

## Decisions

| 决策 | 选择 | 理由 |
|------|------|------|
| 审查标准放在哪里 | `openspec/specs/global/skill-quality-guide.md` | 与 `skill-governance.md` 同级，是平行的治理文档 |
| skill-reviewer 是 Skill 还是 Agent | **Skill**，由 knowledge-curator 加载 | 审查是 knowledge-curator 的知识治理职责子集，无需独立 agent |
| 集成到 knowledge-curator 的哪个步骤 | **新增独立步骤 5**，不挤进步骤 4 Evolution | Evolution 关心"该不该升级"，Quality 关心"写没写对"，两者正交 |
| capability-bootstrap 自查是否设关卡 | **不设关卡**，仅 Checklist 提示 | 符合 Anthropic "先放行后观察"理念 |
| §A 规则哪些是 CRITICAL | A1（编号）、A3（Frontmatter）、A5（引用存在性） | 阻断性错误：编号混乱误导阅读、Frontmatter 缺失破坏治理基础设施、死链导致运行时失败 |
| 跨 Skill 合约检查的级别 | **CRITICAL** | 合约破裂意味着系统行为不确定——这是扫描中发现危害最大的问题类型 |

## Risks / Trade-offs

| Risk | Mitigation |
|------|------------|
| skill-reviewer 审查结果未被采纳 → 机制失效 | CRITICAL 项嵌入 CTO 完工报告，提高可见度。skill-governance 明确"报告问题不阻断创新"，但 CRITICAL 项注入审查列表 |
| §A 规则过多 → 增加 Skill 创建负担 | 第 1 批仅 7 条，覆盖已真实发生的问题。不提前预防未发生的问题 |
| §B 审查依赖 AI 判断 → 结果不稳定 | §B 定位为"建议"级别（WARN），不设 CRITICAL。AI 判断差异通过结构化输出（行号 + 证据 + 推理）来降低歧义 |
| knowledge-curator 步骤膨胀 → 性能下降 | 步骤 5 仅在 `modifiedFiles` 包含 Skill 文件时触发，绝大多数变更（SRC 代码变更）直接跳过 |
| B4 行数硬区间（80-200）过于教条 | 区间是"健康区间"而非硬性阻断。45 行但有完整指令可以，250 行但全是独立决策点也可以。审查输出标注"注意"而不判定 FAIL |

## Open Questions

- 无。设计已通过 brainstorming 完成，详见 `docs/superpowers/specs/2026-06-18-skill-quality-review-design.md`
