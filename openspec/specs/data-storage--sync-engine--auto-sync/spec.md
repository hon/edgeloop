# 自动市场数据同步设计 — 增量修改

## Purpose

自动市场数据同步的 SyncManager 工厂注册与适配器集成。

## Requirements

### Requirement: SyncManager 注册 Source 工厂

SyncManager SHALL 通过注册的 Source 工厂创建 `OkxAdapter` 或 `TickFlowAdapter` 实例，替代原有的 `OkxSource`/`TickFlowSource`。

#### Scenario: 注册 OkxAdapter 替代 OkxSource
- **WHEN** CLI 调用 `SyncManager.registerSource('OKX', factory)`
- **THEN** 工厂函数返回 `new OkxAdapter({ apiKey, secretKey, passphrase, fetchFn })` 而非 `new OkxSource({ ... })`
- **AND** `OkxAdapter` 内部直接实例化 `OkxClient`，不再包装 `OkxPlugin`

#### Scenario: 注册 TickFlowAdapter 替代 TickFlowSource
- **WHEN** CLI 调用 `SyncManager.registerSource('TICKFLOW', factory)`
- **THEN** 工厂函数返回 `new TickFlowAdapter({ apiKey })` 而非 `new TickFlowSource({ ... })`
- **AND** `TickFlowAdapter` 内部直接实例化 `TickFlowClient`，不再包装 `TickFlowPlugin`

### Requirement: 代理 fetch 独立模块

代理 fetch 逻辑 SHALL 从 `cli.ts` 提取为 `sources/okx/proxy.ts`，导出 `createProxyFetch(proxyUrl: string): typeof fetch`。

#### Scenario: cli.ts 通过独立模块使用代理
- **WHEN** 系统配置了 `https_proxy` 环境变量
- **THEN** CLI 通过 `createProxyFetch(proxyUrl)` 创建代理 fetch 函数
- **AND** 传递给 `OkxAdapter` 构造函数
- **AND** 代理行为（每请求新 TCP → CONNECT → TLS）与提取前完全一致

### Requirement: 新增/修改文件清单更新

同步引擎数据源适配器相关文件 SHALL 按以下清单组织：

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `src/sources/okx/okx-adapter.ts` | **新增** | OkxAdapter 实现 SyncSource |
| `src/sources/okx/client.ts` | **移动** | 从 market-interface/plugins/okx 搬来 |
| `src/sources/okx/mappers.ts` | **移动+修改** | mapper 改为直接输出 CryptoRawRow |
| `src/sources/okx/types.ts` | **移动** | 类型定义 |
| `src/sources/okx/proxy.ts` | **新增** | 代理 fetch 模块（从 cli.ts 提取） |
| `src/sources/tickflow/tickflow-adapter.ts` | **新增** | TickFlowAdapter 实现 SyncSource |
| `src/sources/tickflow/client.ts` | **移动** | 从 market-interface/plugins/tickflow 搬来 |
| `src/sources/tickflow/mappers.ts` | **移动+修改** | mapper 改为直接输出 ARawRow |
| `src/sources/tickflow/types.ts` | **移动** | 类型定义 |
| `src/cli.ts` | **修改** | 注册新 adapter，移除 createProxyFetch |
| `src/index.ts` | **修改** | 导出新 adapter，移除旧 source |

#### Scenario: 适配器文件结构与清单一致
- **WHEN** 查阅 sync-engine 数据源适配器实现
- **THEN** OkxAdapter、TickFlowAdapter、代理 fetch 模块及对应 client/mappers/types 文件按上表组织
