# Tasks: integrate-knowledge-layer

## 1. 修改 cto-orchestrate Bug 流程：插入 INDEX.md 加载步骤

在 Bug 流程「阶段〇」和「阶段一」之间插入新步骤。

**上下文**：当前 Bug 流程从阶段〇直接跳阶段一。需要在阶段〇判定完成后，加载 `knowledge/INDEX.md` 匹配领域。

**具体修改**：在 `.opencode/skills/cto-orchestrate/SKILL.md` 中，找到 Bug 流程「阶段〇」末尾（约第 49 行）和「阶段一」标题之间，插入：

```markdown
## Bug 流程阶段〇.五：知识层加载

在进入阶段一（根因调查）之前：

1. 加载 `knowledge/INDEX.md`
2. 根据 Bug 关键词查「领域速查表」命中领域条目
3. 阅读命中领域的全貌上下文（核心 Specs、数据流、关键决策、已知陷阱）
4. 如果关键词未命中任何领域 → 视为可能跨域 Bug，通读 INDEX.md 全部 5 个领域条目
```

**验证**：
```bash
grep "知识层加载\|阶段〇.五" .opencode/skills/cto-orchestrate/SKILL.md
```

---

## 2. 修改 cto-orchestrate 功能流程：插入 INDEX.md 查询步骤

在功能流程「阶段二（代码影响分析）」的 `codegraph_impact` 之后插入补充步骤。

**具体修改**：在 `.opencode/skills/cto-orchestrate/SKILL.md` 功能流程阶段二（约第 171-173 行），在 `codegraph_impact <symbol>` 行之后插入：

```markdown
   - 如果影响范围覆盖多个模块 → 查询 `knowledge/INDEX.md`，确认受影响领域的已知约束和陷阱
   - 如果 INDEX.md 对应领域条目的「已知陷阱」中有相关记录 → 在 design.md 中标注风险
```

**验证**：
```bash
grep "knowledge/INDEX.md" .opencode/skills/cto-orchestrate/SKILL.md
```

---

## 3. 修改 AGENTS.md：新增步骤 5

在会话启动流程中新增第 5 步。

**具体修改**：在 `AGENTS.md`「会话启动时」第 4 步之后，插入：

```markdown
5. **加载 `knowledge/INDEX.md`** 获取全域领域上下文，了解 5 个业务域的核心 Specs、数据流、代码入口、已知陷阱。后续所有 Bug 排查和功能开发均以此索引为语义入口。
```

并将原第 5 步 → 第 6 步。

**验证**：
```bash
grep "knowledge/INDEX.md" AGENTS.md
```

---

## 4. 修改 ADR 模板：状态枚举标准化

**具体修改**：在 `knowledge/decisions/ADR-000-template.md` 中：
- 将状态字段从 `> **状态**：模板 | **日期**：YYYY-MM-DD | **决策者**：—` 改为 `> **状态**：模板 | **日期**：YYYY-MM-DD | **决策者**：— | **相关 ADR**：—`
- 在文件末尾备注中增加状态枚举说明：

```markdown
## 状态说明

| 状态 | 含义 |
|------|------|
| 提案 | 决策已提出，正在讨论 |
| 已接受 | 决策已通过，正在执行 |
| 已废弃 | 决策已被推翻或不再适用 |
| 已取代 | 被另一个 ADR 取代（在「相关 ADR」字段中注明） |
```

**验证**：
```bash
grep "提案.*已接受.*已废弃.*已取代" knowledge/decisions/ADR-000-template.md
```

---

## 5. 最终验证

```bash
# 确认所有集成点
grep -n "知识层加载\|阶段〇.五" .opencode/skills/cto-orchestrate/SKILL.md
grep -n "knowledge/INDEX.md" .opencode/skills/cto-orchestrate/SKILL.md
grep -n "knowledge/INDEX.md" AGENTS.md
grep "提案.*已接受" knowledge/decisions/ADR-000-template.md
```

---

## 自检清单

- [ ] cto-orchestrate Bug 流程已插入阶段〇.五
- [ ] cto-orchestrate 功能流程已插入 knowledge 查询
- [ ] AGENTS.md 已新增步骤 5
- [ ] ADR 模板状态枚举已标准化
