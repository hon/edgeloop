# Proposal: migrate-experiences-to-knowledge

## Why

`.opencode/experiences/` 中有 11 条经验，分布在 7 个话题分类。这些经验是知识层的原始素材，但当前 `knowledge/lessons/lesson-index.md` 为空壳。`knowledge-layer.md` §11.3 定义的迁移是将经验从"离散文件"升级为"领域语义索引"的关键一步。

## What Changes

- **填充** `knowledge/lessons/lesson-index.md`：11 条经验按话题分类写入，每条增加"关联领域"元信息
- **更新** `knowledge/INDEX.md`：5 个领域条目的「已知陷阱」小节从"待积累"更新为实际链接
- **重定向** `.opencode/experiences/INDEX.md`：指向 `knowledge/lessons/lesson-index.md`
- **更新** `AGENTS.md`：经验加载指令从 `experiences/INDEX.md` 改为 `knowledge/lessons/lesson-index.md`
- **更新** `knowledge-layer.md` §11.3：标记为已完成

## Capabilities

### New Capabilities

*（本次变更不引入新 capability。）*

### Modified Capabilities

- `knowledge-layer`: §11.3 经验迁移步骤执行完毕，`knowledge/lessons/` 从空壳变为有内容。

## Impact

| 影响范围 | 说明 |
|----------|------|
| `knowledge/lessons/lesson-index.md` | 从空壳 → 填充 11 条经验（按话题分类） |
| `knowledge/INDEX.md` | 5 个领域条目的「已知陷阱」更新 |
| `.opencode/experiences/INDEX.md` | 内容改为重定向 |
| `AGENTS.md` | 经验加载路径更新 |
| `openspec/specs/global/knowledge-layer.md` | §11.3 标记完成 |
