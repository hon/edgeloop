## Context

当前 `sync-data/` 目录位于项目根目录，存放 `packages/market-data-sync/` 的配置文件和运行时数据（DuckDB 数据库、同步状态）。此目录被 `packages/market-data-sync/`（产出）、`packages/market-data-local/`（消费）和 `apps/scanner/`（消费）三个包引用。

项目使用 pnpm workspaces Monorepo 结构，按约定应将与特定包关联的运行时数据放在 `data/<package-name>/` 下，而非根目录。

## Goals / Non-Goals

**Goals:**
- 将 `sync-data/` 重命名为 `data/market-data-sync/`
- 更新所有硬编码路径引用
- 建立 `data/` 作为运行时数据统一存放目录的约定

**Non-Goals:**
- 不修改市场数据同步的任何功能逻辑
- 不改变 `DataSourcePlugin` 接口
- 不涉及其他包的运行时数据布局（仅建立约定）

## Decisions

| 决策 | 方案 | 备选 | 理由 |
|------|------|------|------|
| 目录命名规则 | `data/<package-name>/` | `data/<domain>/` | package-name 与 Monorepo 包名一一对应，定位更直接 |
| 路径解析方式 | 硬编码常量 + `resolve(__dirname, ...)` | 环境变量/配置文件 | 目前仅有 3 个消费者，硬编码足够简单；未来如需可配置再提取 |
| .gitkeep 处理 | 在新目录创建，删除旧目录 | 保留旧目录 | 空目录不提交 git，.gitkeep 是规范做法 |

## Risks / Trade-offs

- **破坏性变更**：如果在实施期间有人手动运行 sync CLI 或 scanner，路径不匹配会报错。→ 实施后立即验证 `pnpm test` + `openspec/opsx-apply` 内置的基线测试
- **文档不同步**：plan 和 design doc 中有大量路径引用，漏改会导致后续阅读困惑。→ 使用 `rg` 全文搜索 `sync-data` 确保无遗漏

## Open Questions

无。改动范围已在 proposal 中完整列出。
