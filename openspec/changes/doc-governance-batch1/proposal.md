## Why

`doc-governance.md` 规范已定稿，但其定义的核心机制——Spec Orphan 检测——尚未实现。项目中 ~50 个 spec 持续膨胀，模块已重构但旧 spec 无人标记过时。需要落地第一批基础设施，让 orphan 检测逻辑可运行，为后续 knowledge-curator 全量模式集成做好准备。

## What Changes

- 创建 `knowledge/meta/doc-governance-state.json` 持久化状态文件模板
- 构建独立的 Spec Orphan 检测脚本，实现 §3.1 的 2 级回退路径检测逻辑（主路径 → 回退父路径）
- 检测脚本支持：遍历 spec、路径映射、状态更新（新增 orphan / 自动复活 / 超时推进）、归档移动、报告输出
- 更新 `knowledge/INDEX.md` 追加 doc-governance 的索引条目

## Capabilities

### New Capabilities
<!-- 本变更是对已有规范 doc-governance.md 的基础设施落地，不引入新的独立 spec -->
无新的独立 spec。实施逻辑完全由 `openspec/specs/global/doc-governance.md` 定义。

### Modified Capabilities
无。不修改任何已有 spec 的接口契约。

## Impact

- 新增文件: `knowledge/meta/doc-governance-state.json`（持久化状态）
- 新增脚本: `.opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts`（独立检测脚本）
- 修改文件: `knowledge/INDEX.md`（追加 doc-governance 索引条目）
- 依赖: knowledge-curator 全量模式（尚未实施）——检测脚本设计为独立可运行，全量模式落地时直接调用
