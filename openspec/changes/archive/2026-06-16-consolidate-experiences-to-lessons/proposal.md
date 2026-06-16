# Proposal: consolidate-experiences-to-lessons

## Why

`migrate-experiences-to-knowledge` 将 11 条经验浓缩为总结存入 `lesson-index.md`，但丢失了排查思路、根因链路、代码引用等关键细节。`.opencode/experiences/` 与 `knowledge/lessons/` 两处并存造成混乱。应合二为一：详细文件移入 `knowledge/lessons/`，删除 `.opencode/experiences/`。

## What Changes

- **移动** 11 个经验文件从 `.opencode/experiences/` → `knowledge/lessons/lesson-NNN-*.md`，保留完整内容，增加关联领域元信息
- **重写** `knowledge/lessons/lesson-index.md` 为纯目录索引
- **删除** `.opencode/experiences/` 整个目录
- **更新** 7 处活跃代码引用（docs-curator、cto-orchestrate、error-handling-guide、pytdx-source/spec、ai-orchestrator-foundation、knowledge-layer、ai-coding-capability）

## Impact

| 影响范围 | 说明 |
|----------|------|
| `knowledge/lessons/` | 11 个新文件 + 重写索引 |
| `.opencode/experiences/` | 删除 |
| `.opencode/skills/` | 3 个 skill 引用更新 |
| `openspec/specs/` | 2 个 spec 引用更新 |
