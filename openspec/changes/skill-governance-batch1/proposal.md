## Why

`skill-governance.md` 已定稿发布，但文档中定义的全部治理基础要求均未落地：13 个 Skill 的 frontmatter 缺失 `category`/`status`/`created`/`updated` 字段；3 个 Skill 的 `description` 为摘要式而非"当 XX 时使用"格式；8 个 Skill 缺少 `## Gotchas` 段；13 条 Lesson 仍使用旧字段（`tags`/`related`/`date`）而非新字段（`topic`/`gotcha`/`related_skills`）；`docs-curator` 未按规划改名为 `knowledge-curator`；`ai-coding-capability.md` 声称改名已完成但与实际不一致。不完成这批治理基础工作，后续第二批（自动化扫描）和第三批（完整闭环）将无法建立——知识升格链、Gotcha 自动推送、stale 检测都依赖 frontmatter 标准化。

## What Changes

1. **`docs-curator` → `knowledge-curator` 改名**：重命名 agent 文件（`.opencode/agent/docs-curator.md` → `knowledge-curator.md`）和 skill 目录（`skills/docs-curator/` → `skills/knowledge-curator/`），更新所有交叉引用（`cto.md`、`cto-orchestrate/SKILL.md`、`skill-governance.md`、`knowledge-layer.md`、`ai-coding-capability.md`、skill 自身的 `name`/`description`）
2. **Skill frontmatter 补全**：13 个 Skill 的 `SKILL.md` frontmatter 统一追加 `category`、`status`、`created`、`updated` 字段，值从 skill-governance.md §2.1 分类体系推导
3. **`description` 格式修正**：`arch-guardian`、`cto-progress`、`docs-curator`（→`knowledge-curator`）3 个摘要式 description 改为"当 XX 时使用"格式
4. **`## Gotchas` 段补全**：8 个缺失 Gotchas 段的 Skill 追加占位注释（`<!-- 暂无 Gotchas，knowledge-curator 将在相关 lesson 产生后自动填充 -->`）
5. **Lesson frontmatter 升级**：13 条 Lesson 从旧字段（`tags`/`related`/`date`/`importance`/`domain`）迁移到新字段（`topic`/`gotcha`/`related_skills`/`domain`=英文 kebab-case / `created`/`updated`/`lesson_number`），从「结论/方案」章节凝练 `gotcha`
6. **`lesson-index.md` 字段更新**：索引表追加 `topic` 列展示
7. **`ai-coding-capability.md` 同步**：将 docs-curator → knowledge-curator 的不一致修正为真实状态（agent 文件名、skill 目录名），移除"已完成"标记改为"本次变更中"
8. **`skill-governance.md` §1.1 状态更新**：移除"knowledge-curator 尚在开发中"表述，标注第一批已实施
9. **`knowledge-layer.md` 引用更新**：docs-curator → knowledge-curator

## Capabilities

### Modified Capabilities

- `skill-governance`：§1.1 当前状态描述从"knowledge-curator 尚在开发中"更新为第一批已实施
- `ai-coding-capability`：§2.1/§2.2/§2.5 knowledge-curator 条目从"已完成"修正为实施中，agent 文件名和 skill 目录名与实际对齐
- `knowledge-layer`：§8.4/§9 所有 docs-curator 引用替换为 knowledge-curator
- `cto-orchestrate`：Bug/功能流程中所有 docs-curator subagent 引用替换为 knowledge-curator
- `cto-agent`：Subagent 注册表中 docs-curator → knowledge-curator

## Impact

- **Agent 文件**：`.opencode/agent/docs-curator.md` → `knowledge-curator.md`（1 新增 + 1 删除），`cto.md`（1 处引用更新）
- **Skill 文件**：`skills/docs-curator/SKILL.md` → `skills/knowledge-curator/SKILL.md`（1 新增 + 1 删除 + 目录重命名），12 个现有 Skill SKILL.md（frontmatter 补全 + description/Gotchas 修正）
- **Lesson 文件**：13 条 `knowledge/lessons/lesson-NNN-*.md`（frontmatter 升级），`lesson-index.md`（索引表更新）
- **Spec 文档**：`skill-governance.md`（§1.1 状态更新），`ai-coding-capability.md`（4 处修正），`knowledge-layer.md`（5+ 处引用更新），`cto-orchestrate/SKILL.md`（6 处引用更新）
