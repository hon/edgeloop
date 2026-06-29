## Why

Dashboard 应用（`src/apps/dashboard/`）是早期统一的多市场扫描前端界面。随着扫描功能分布到各市场自有页面（A 股 `a-shares/web/ScannerPage.tsx`、Crypto `crypto/web/ScannerPage.tsx`），该 app 已不再被使用。删除可减少维护负担和 workspace 冗余。

## What Changes

1. **删除** `src/apps/dashboard/` 目录（含 `web/` 前端源码 + `dist-public/` 构建产物）
2. **更新引用配置**（5 处）：
   - `pnpm-workspace.yaml` — 移除 workspace 声明
   - `AGENTS.md` — 移除目录描述和 spec 前缀规约
   - `openspec/config.yaml` — 移除 spec 映射
   - `knowledge/INDEX.md` — 移除目录条目

## Capabilities

### New Capabilities

无新增能力。

### Modified Capabilities

无 spec 级别的需求变更。Dashboard 的 spec（`apps--dashboard--scanner-ui`）映射的路径 `src/apps/dashboard/scanner-ui/` 与实际路径 `src/apps/dashboard/web/` 早已不一致，本次一并清理。

## Impact

- **删除代码**：`src/apps/dashboard/` 下约 2.5K LOC（源码 + 测试 + 构建产物）
- **引用清理**：5 个配置文件
- **无功能影响**：后端 `src/services/scanner/`、各市场 app、admin 均不依赖 dashboard
