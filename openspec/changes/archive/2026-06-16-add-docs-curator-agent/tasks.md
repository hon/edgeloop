# Tasks: add-docs-curator-agent

## 1. 创建 docs-curator skill 文件

创建 `.opencode/skills/docs-curator/SKILL.md`，包含完整 5 步工作流。

**上下文**：skill 是 agent 的行为定义。参考 `arch-guardian` 的 SKILL.md 结构和 `cto-orchestrate` 的流程格式，按 design.md 决策 3 的 5 步编写。

**验证**：
```bash
ls .opencode/skills/docs-curator/SKILL.md && echo "EXISTS"
```

---

## 2. 创建 docs-curator agent 文件

创建 `.opencode/agent/docs-curator.md`，标准的 subagent 定义。

**上下文**：参考 `arch-guardian.md` 的极简格式（frontmatter + 一句话定位 + 加载 skill）。

**验证**：
```bash
ls .opencode/agent/docs-curator.md && echo "EXISTS"
```

---

## 3. 修改 cto.md 声明新 subagent

在 `cto.md` 的「技能」段落下新增 docs-curator 条目。

**上下文**：现有格式为 `- \`skill-name\` — 描述`。新增一行：
```
- \`docs-curator\` — 文档同步 + 知识层维护 + 经验捕获（在 /opsx-apply 完成后自动调用）
```

**验证**：
```bash
grep "docs-curator" .opencode/agent/cto.md
```

---

## 4. 修改 cto-orchestrate SKILL.md：替换步骤 2 和步骤 4

**4a**：找到步骤 2「文档同步检查」（约第 207-231 行），替换为：

```markdown
2. **文档同步与知识层维护**（审查通过后、合并前执行）

   调用 `docs-curator` subagent 执行文档同步 + 知识层维护 + 经验捕获：
   ```
   subagent: docs-curator
   prompt: 对变更 <change-name> 执行文档同步与知识层维护。变更文件列表：[列出]，code-reviewer 报告：[引用]
   ```
   docs-curator 将返回结构化报告，包含 README 更新、架构总览更新、知识层更新、经验捕获的详细结果。
```

**4b**：删除原步骤 4「经验捕获与知识层维护」（约第 239-252 行），内容已整合到步骤 2 的 docs-curator 调用中。步骤编号从 3→4、4→5→3→4、5→3→5 重新编排（原步骤 1 代码审查 → 步骤 2 文档同步与知识层维护 → 步骤 3 合并与归档 → 步骤 4 输出完工报告）。

**验证**：
```bash
grep "docs-curator" .opencode/skills/cto-orchestrate/SKILL.md
grep "文档同步与知识层维护" .opencode/skills/cto-orchestrate/SKILL.md
```

---

## 5. 修改 cto-orchestrate SKILL.md：完工报告模板合并行

找到完工报告模板（约第 254-277 行），将：

```markdown
     | 📖 **Docs Sync** — README + architecture-overview + N 关联文档 | 已同步/无需变更 |
     | 🧠 **知识层维护** — bugs / lessons / change-index / INDEX.md | 新增/无需变更（列出具体文件） |
```

替换为：

```markdown
     | 📚 **Docs Curator** — 文档同步 + 知识层维护报告 | 见下方详情 |
```

同时更新「说明」部分（约第 279-288 行），将「Docs Sync」和「知识层维护」的说明合并为：

```markdown
    - **Docs Curator** 项：docs-curator subagent 在 code-reviewer 通过后自动运行，涵盖 README 同步、architecture-overview 检查、知识层维护（bugs/lessons/change-index/INDEX.md/domains）、经验捕获。详情见 subagent 返回的结构化报告。
```

**验证**：
```bash
grep "Docs Curator" .opencode/skills/cto-orchestrate/SKILL.md
! grep "Docs Sync" .opencode/skills/cto-orchestrate/SKILL.md  # 确认旧行已移除
! grep "知识层维护" .opencode/skills/cto-orchestrate/SKILL.md  # 确认旧行已移除（仅在说明段落保留引用）
```

---

## 6. 修改 knowledge-layer.md §8.4：维护责任归属更新

更新 `openspec/specs/global/knowledge-layer.md` §8.4 表头和原则说明。

**具体修改**：
- 表头 `CTO agent` → `docs-curator agent`
- 保留「会话启动」行归属 CTO（加载 INDEX.md 获取上下文是编排职责）
- 「原则」段落：`CTO agent 不等待人工指令` → `docs-curator agent 在 code-reviewer 通过后自动执行`

**验证**：
```bash
grep "docs-curator" openspec/specs/global/knowledge-layer.md
```

---

## 7. 更新 ai-coding-capability.md

按 `capability-bootstrap` skill 步骤 6 的维护规则更新能力文档：

**7a**：§2.1 Agent 清单新增条目：
```
| **Docs Curator** | subagent | `.opencode/agent/docs-curator.md` | 变更后文档同步 + knowledge/ 层维护 + 经验捕获 | code-reviewer 通过后自动调用 |
```

**7b**：§2.5 拓扑图更新，在 CTO 节点下新增 docs-curator 子节点：
```
    └─ cto-progress ── inventory.json
    └─ docs-curator（新增）
```

**7c**：§3 新增缺口条目 `docs-curator`（P1 — 文档自动化，放在 §3.3 知识层缺口末尾）：
```
#### 3.3.5 `docs-curator` agent（文档维护者） ✅ 已构建

| 项目 | 内容 |
|------|------|
| **类型** | subagent |
| **状态** | ✅ 已完成 |
| **职责** | 变更实施后一站式同步 README、architecture-overview、knowledge/ 层，捕获经验，输出结构化维护报告 |
| **输入** | 变更名称 + 修改文件列表 + code-reviewer 报告 |
| **输出** | 文档维护报告（含已更新文件清单和无需变更项） |
| **触发时机** | code-reviewer 通过后、archive 前由 CTO 自动调用 |
```

**7d**：§5.1 集成点更新：
```
/opsx-apply ──→ [code-reviewer] → [docs-curator] → /opsx-archive
```

**7e**：§5.2 表格新增一行：
```
| `/opsx-apply` 全部完成后 | docs-curator | 在 code-reviewer 通过后、archive 前自动运行 |
```

**验证**：
```bash
grep "docs-curator\|Docs Curator" openspec/specs/global/ai-coding-capability.md
```

---

## 8. 最终验证

```bash
# 确认所有新文件存在
ls .opencode/agent/docs-curator.md .opencode/skills/docs-curator/SKILL.md

# 确认所有修改的引用正确
grep -r "docs-curator" .opencode/agent/cto.md .opencode/skills/cto-orchestrate/SKILL.md openspec/specs/global/knowledge-layer.md openspec/specs/global/ai-coding-capability.md

# 确认 cto-orchestrate 无残留的 Docs Sync / 知识层维护 独立行
! grep "📖 \*\*Docs Sync" .opencode/skills/cto-orchestrate/SKILL.md
! grep "🧠 \*\*知识层维护" .opencode/skills/cto-orchestrate/SKILL.md
```

---

## 自检清单

- [x] docs-curator SKILL.md 5 步工作流完整
- [x] cto-orchestrate 步骤 2 和 4 已替换为 docs-curator subagent 调用
- [x] cto-orchestrate 完工报告模板已合并为单行
- [x] knowledge-layer.md §8.4 归属已更新
- [x] ai-coding-capability.md 4 处更新（§2.1 / §2.5 / §3 / §5）
- [x] cto.md 已声明新 subagent
