# skill-reviewer 规则检查清单

> 本文档是 `skill-quality-guide.md` §A 规则的逐项执行清单，供 skill-reviewer 在步骤 2 中按序执行。

## A1：有序列表编号连续 + 同级标题字形一致

**检查步骤**：
1. 提取 SKILL.md 中所有以数字 + 英文句点开头的有序列表行（正则：`^\d+\.\s`）
2. 按出现顺序分组（每组以第一个 `1. ` 起始，遇到 `1. ` 重置）
3. 逐组检查：编号从 1 开始、每步递增 1、无半截编号（如 `1.b`、`2a`）、无中文数字（`一.` `二.` 等）
4. 中文字符检查：搜索 `零` vs `〇` 混用情况
5. 同级标题字形一致性：提取所有同级标题（如 `##` 层级），检查标题中使用的数字字形（`〇`/`零`/`一`/`二`/`三`/`四`/`五`）在全文中是否统一，不可混用

**FAIL 条件**：任一组有序列表违反以上任一规则，或同级标题数字字形不一致

## A2：标题层级不跳

**检查步骤**：
1. 提取所有 Markdown 标题行（正则：`^#{1,6}\s`）
2. 提取每个标题的层级（`#` 数量）
3. 遍历相邻标题对，检查：下级标题的层级 ≤ 上级标题 + 1，同级标题在同一文件中的嵌套关系保持树形结构一致
4. 忽略代码块内的 `#` 行

**FAIL 条件**：存在跳级（差 > 1）

## A3：Frontmatter 必填字段齐全

**检查步骤**：
1. 检查 SKILL.md 是否以 `---` 开头（frontmatter 标记）
2. 提取 `---` ... `---` 之间的 YAML 内容
3. 检查以下 6 个字段是否存在且值非空：`name`、`description`、`category`、`status`、`created`、`updated`
4. 验证 `status` 值为合法枚举：`draft` / `active` / `deprecated`
5. 验证 `category` 值为合法枚举：`library-api-reference` / `product-verification` / `data-fetching-analysis` / `code-scaffolding` / `code-quality-review` / `ci-cd-deployment` / `runbooks`

**FAIL 条件**：任一必填字段缺失、为空、或值不在合法枚举中

## A4：description 使用触发句式

**检查步骤**：
1. 读取 frontmatter 中 `description` 字段的值
2. 检查是否以「当」（中文）或「When」（英文）开头
3. 检查是否包含「时使用」或「use when」短语
4. 排除摘要式描述

**FAIL 条件**：description 不满足触发句式

## A5：引用的 Skill/Agent 存在

**检查步骤**：
1. 提取所有指向其他 Skill 的 Markdown 链接：正则 `\[.*?\]\(\.\.\/[^)]+\/SKILL\.md\)`
2. 提取所有「加载 xxx skill」模式文本
3. 对每个引用：解析相对路径、检查 `.opencode/skills/<name>/SKILL.md` 是否存在、检查 agent 文件 `.opencode/agent/<name>.md` 是否存在（若是 agent 引用）
4. 记录不存在的引用

**FAIL 条件**：存在指向不存在文件的引用

## A6：Gotchas 段存在且非空

**检查步骤**：
1. 搜索 `## Gotchas` 标题
2. 若不存在 → 检查是否有等效段（`## 常见陷阱` `## Red Flags` `## 常见遗漏`）→ FAIL（需重命名为 `## Gotchas`）
3. 若存在 → 检查段内容：排除仅占位注释（`<!-- 暂无...` `<!-- TODO: ... -->`）、排除空段
4. 若内容为空或仅有占位 → FAIL

**FAIL 条件**：无 `## Gotchas` 段，或内容为占位

## A7：references/ 声明完整

**检查步骤**：
1. 检查 `.opencode/skills/<name>/references/` 目录是否存在且非空
2. 若 references/ 存在：列出目录中所有 `.md` 文件、在 SKILL.md 中搜索每个文件名是否被提及、检查 SKILL.md 是否以列表声明了 references/ 下所有文件及用途
3. 若 references/ 不存在 → 跳过

**FAIL 条件**：references/ 有文件但 SKILL.md 中未声明或声明不完整
