## Why

目前数字货币市场（加密货币）的交易扫描功能仅通过 Dashboard 的 MarketSelector 中的 OKX 选项间接使用，缺乏独立的、专注于数字货币市场的 Web 界面。根据 architecture-overview.md 的目录规划，`src/apps/crypto/` 已列为计划中的数字货币 Web UI（Scanner Dashboard 等，逐步迁移）。本次变更将创建独立的数字货币 Scanner 应用，为用户提供专注于加密货币市场的扫描体验。

## What Changes

1. **新增 `src/apps/crypto/web/` 目录** — 创建数字货币市场专属的 Scanner UI 应用，包含完整的 React 前端
2. **从 `apps/dashboard/web/` 移植 Scanner UI 组件** — 包括 MarketSelector, RulePicker, ScanButton, ScanResult, useApiCall hook, scan.ts API 层，以及配套测试
3. **针对加密市场适配** — MarketSelector 默认选中 OKX 源，标题和文案面向数字货币
4. **更新 `pnpm-workspace.yaml`** — 注册新包 `@hon/edgeloop/crypto-ui`
5. **更新 `ecosystem.config.js`** — 添加 crypto 应用的 PM2 配置（指向 `services/scanner/` 后端）
6. **更新 `architecture-overview.md` 中的状态标记** — crypto 从 📋 变为 ✅
7. **后端无变更** — 现有 `services/scanner/` 已完整支持 OKX 数据源的扫描 API

## Capabilities

### New Capabilities

- `apps--crypto--scanner-ui`: 数字货币 Scanner 前端界面，基于 React 19 + Vite，提供市场选择、规则选择、扫描触发、结果展示功能，默认连接 OKX 数据源

### Modified Capabilities

- `apps--dashboard--scanner-ui`: 无 spec 层面的需求变更。Dashboard 的 Scanner UI 保持不变
- `global/architecture-overview.md`: 更新 src/apps/crypto/ 状态从 📋 计划中 → ✅ 已实现

## Impact

- **新增代码**: `src/apps/crypto/web/` 全部文件（约 20 个文件，包含组件、API 层、hook、测试、配置）
- **修改文件**: `pnpm-workspace.yaml`（新增 `src/apps/crypto/web` 包注册）
- **配置文件**: `ecosystem.config.js`（新增 crypto 应用的 PM2 条目）
- **文档**: `openspec/specs/global/architecture-overview.md`（更新 crypto 状态）
- **无后端变更**: Scanner 后端服务已完整支持
