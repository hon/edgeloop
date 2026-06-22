## Context

`doc-governance.md` 规范定义了 Spec Orphan 检测的完整规则，但尚未有可运行的实现。当前 knowledge-curator 仅有轻型模式（每次变更后运行），全量模式（含 governance 报告、orphan 检测）属于 `skill-governance.md` §11 第三批规划，尚未实施。

本次变更构建独立可运行的检测脚本，降低对全量模式的耦合度：脚本本身不依赖 knowledge-curator 工作流，可在全量模式落地前手动执行，落地后直接嵌入为 §8.3 步骤 9 的子调用。

## Goals / Non-Goals

**Goals:**
- 创建 `doc-governance-state.json` 持久化模板，结构对齐 §3.5
- 构建 `spec-orphan-detector.ts` 脚本，完整实现 §3.1 的 2 级回退检测逻辑
- 脚本支持：spec 遍历 → 主路径检测 → 回退父路径检测 → 状态更新（新增/复活/超时/归档） → 报告输出
- 支持 `--dry-run` 模式，首次扫描不修改状态文件，仅输出预期变更
- 更新 `knowledge/INDEX.md` 追加治理基础设施的索引条目

**Non-Goals:**
- 不修改 knowledge-curator SKILL.md（全量模式尚未实施，集成留待后续）
- 不执行真实的归档操作（仅输出报告，归档由 knowledge-curator 全量模式执行）
- 不处理 lesson / ADR / README 的废弃检测（属于 v2 第二批）

## Decisions

### D1: 脚本放置位置 — `.opencode/skills/knowledge-curator/scripts/`

**选择**: 放在 knowledge-curator skill 的 `scripts/` 目录下。

**理由**: 
- 最终调用方是 knowledge-curator（全量模式步骤 9）
- 遵循 skill 目录结构规范（`skill-governance.md` §3.1）
- 脚本和 skill 同目录，降低未来集成的认知负担

**备选**: 放在 `scripts/` 项目根目录 → 拒绝，缺乏语义归属。

### D2: 2 级回退检测的路径映射算法

```
spec 名称: <module>--<submodule>--<name>  (3 段)
主路径:   src/<module>/<submodule>/<name>/
父路径:   src/<module>/<submodule>/

spec 名称: <module>--<name>  (2 段)
主路径:   src/<module>/<name>/
父路径:   src/<module>/

spec 名称: <module>  (1 段)
主路径:   src/<module>/
父路径:   无 → 直接判定 orphan
```

**选择**: 先 fs.existsSync(mainPath)，失败再 fs.existsSync(fallbackPath)，两级都失败才标记 orphan。

**理由**: 功能级 spec（如 `strategy-signal--strategy-runner--bollinger`）描述父模块内的子功能，不要求对应独立目录。父路径存在即证明代码域活跃。§3.2 有详细论证。

### D3: 不使用外部依赖

**选择**: 仅使用 Node.js 内置 `fs`、`path` 模块，零 npm 依赖。

**理由**: 
- 检测逻辑简单（路径存在性检查 + JSON 读写），不需要框架
- 降低 knowledge-curator 全量模式集成的依赖复杂度
- 脚本可独立执行：`npx tsx spec-orphan-detector.ts`

### D4: 归档操作由脚本检测但不执行

**选择**: 脚本检测 deprecated > 7 天的 spec 并在报告中列出，但实际文件的 `mv` 操作由 knowledge-curator 全量模式统一执行。

**理由**: 
- 归档涉及多个 spec 目录的移动，出错影响面大
- knowledge-curator 全量模式有完整的错误处理和工作流上下文
- 脚本保持"检测 + 报告"的单一职责

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 脚本路径映射与 spec 命名实际使用不一致 | `--dry-run` 模式让 CTO 先预览 orphan 列表，确认无误后再写入 |
| 首次扫描发现大量孤儿时 CTO 难以逐一处理 | 报告按优先级分组（CRITICAL/WARN/INFO），并提供批量操作建议 |
| 状态文件被手动修改后格式异常 | 启动时校验 JSON schema，格式错误时报错退出而非静默覆盖 |
| 功能级 spec 的父路径也不存在时（如整个模块被删除）仍会标记 orphan → 这是正确行为 | 无 |
