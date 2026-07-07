## Context

arch-guardian 架构健康检查（2026-07-07）发现多项文档-代码同步问题：

1. **8 个孤立 spec**：`apps--dashboard--*`（3个）和 `apps--scanner--*`（5个）对应的 `src/apps/dashboard/` 和 `src/apps/scanner/` 目录不存在。这些 spec 是早期架构规划遗留产物，dashboard 和 scanner 前端 UI 尚未独立成 app
2. **3 个 README 内容不完整**：`apps/a-shares/` 和 `apps/crypto/` 缺 API 概览，`shared/errors/` 缺一句话描述
3. **inventory.json 未同步**：8 个活跃代码包未在 inventory 中登记
4. **src/services/trading/ 缺 spec**：trading 聚合服务自重构后一直缺少独立规范文档

## Goals / Non-Goals

**Goals:**
- 清理过时 spec，保持 `openspec/specs/` 仅包含有对应代码的活跃规范
- 补充 trading 服务的规范文档，使其与代码、README 一致
- 修复所有 README 内容缺失
- 更新 inventory.json 反映当前代码结构

**Non-Goals:**
- 不创建 `apps/dashboard/` 或 `apps/scanner/` 目录（那是未来的功能开发）
- 不修改任何 TypeScript/Python 源码
- 不改动 trading 服务的功能或 API

## Decisions

| 决策 | 选择 | 原因 |
|------|------|------|
| 孤立 spec 处理方式 | 标记为 orphan → 移至 archive | 遵循项目 doc-governance 流程，不硬删（保留历史记录） |
| trading spec 位置 | `openspec/specs/services--trading/spec.md` | 符合 `{module}--{submodule}` 命名规约 |
| inventory 更新策略 | 补充遗漏包名，不重构现有结构 | 最小改动，后续可统一做 inventory 治理 |

## Risks / Trade-offs

- 归档的 spec 在 git 历史中可回溯，不会丢失
- README 修复只是文本补充，无功能风险
- inventory 新增条目需要保持格式一致，后续可能需统一治理
