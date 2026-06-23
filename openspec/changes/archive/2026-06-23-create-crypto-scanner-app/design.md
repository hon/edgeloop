## Context

目前 Dashboard 应用（`src/apps/dashboard/web/`）包含一套完整的 Scanner UI，支持 A股（tickflow）和加密货币（OKX）两个数据源的扫描。其组件包括 MarketSelector、RulePicker、ScanButton、ScanResult、useApiCall hook 和 scan.ts API 层，配套完整的 Vitest + MSW 测试。

架构总览（architecture-overview.md）已规划 `src/apps/crypto/` 作为数字货币专属 Web UI，标记为 📋 计划中。

Scanner 后端服务（`src/services/scanner/`）已完整实现 OKX 数据源支持，提供 `/api/rules`、`/api/scan-all`、`/api/scan-all/stream` 等端点。本次变更仅需前端新包，无后端改动。

## Goals / Non-Goals

**Goals:**
- 创建 `src/apps/crypto/web/` 数字货币 Scanner 应用，可独立开发和部署
- 从 Dashboard 移植全部 Scanner UI 组件、API 层、hook、测试，保持功能一致
- 针对加密市场做适应性调整：默认 OKX 源、币种相关的文案和品牌
- 注册到 pnpm workspace 和 PM2 配置
- 更新架构文档中 crypto 的状态

**Non-Goals:**
- 不修改 Dashboard 的现有 Scanner UI（保持不变）
- 不修改 Scanner 后端服务（`services/scanner/`）
- 不引入新的扫描规则或数据源
- 不实现 crypto 专属的新功能（如链上数据分析、DeFi 协议扫描等）
- 不涉及后端认证/授权（沿用服务层已有的 JWT 校验）

## Decisions

### Decision 1: 独立包 vs monorepo 子目录

| 选项 | 方案 |
|------|------|
| **选择** | 独立 pnpm workspace 包 `@hon/edgeloop/crypto-ui`，注册在 `pnpm-workspace.yaml` |
| **理由** | 与 Dashboard（`@hon/edgeloop/scanner-ui`）模式一致，可独立构建和部署 |
| **替代** | 直接在 dashboard 中增加 crypto 页面 — 违背架构规划的独立应用分层 |

### Decision 2: 代码复用策略 — 复制而非共享

| 选项 | 方案 |
|------|------|
| **选择** | 从 Dashboard 复制组件代码到 crypto 目录，做适应性修改 |
| **理由** | (1) crypto 和 dashboard 是独立部署的两个应用，共享组件会引入跨包依赖；(2) 两个应用未来演化方向不同（crypto 可能增加链上数据、DeFi 等功能），适合各自维护；(3) 当前组件数量少（5 个组件 + 1 个 hook + 1 个 API 文件），复制成本低 |
| **替代** | 抽离为 shared UI 库 — 过早抽象，两个应用当前 UI 代码几乎相同，抽离后仅一处引用反而增加理解成本 |

### Decision 3: MarketSelector 默认值

| 选项 | 方案 |
|------|------|
| **选择** | MarketSelector 默认选中 OKX，去除 A股选项，只保留加密货币数据源 |
| **理由** | crypto 是数字货币专属应用，不需要显示 A股市场选项。将来可以增加其他交易所（Binance、Coinbase 等）|
| **替代** | 保留 tickflow 选项 — 不符合 crypto 应用的定位 |

### Decision 4: 前端开发服务器端口

| 选项 | 方案 |
|------|------|
| **选择** | 端口 5174（Dashboard 使用 5173），代理 `/api` → `localhost:3000` |
| **理由** | 避免与 Dashboard 的 Vite dev server 端口冲突，可同时在本地运行 |

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 组件代码与 Dashboard 重复，未来一方更新不同步 | 两个应用演化路径不同；如发现大量共性需求，可后续抽离 shared UI 包 |
| 测试文件复制后与 Dashboard 测试内容高度相似 | 属可接受范围，两个应用的测试各自独立维护 |
| MarketSelector 仅保留 OKX 一个选项页面显得空旷 | 可接受 MVP 状态，后续逐步增加更多交易所选项（Binance、Coinbase 等）|
