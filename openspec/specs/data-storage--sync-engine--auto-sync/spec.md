# 自动市场数据同步设计 — 增量修改

## MODIFIED Requirements

### Requirement: SyncManager 注册 Source 工厂

#### Scenario: 注册 OkxAdapter 替代 OkxSource
- **WHEN** CLI 调用 `SyncManager.registerSource('OKX', factory)`
- **THEN** 工厂函数返回 `new OkxAdapter({ apiKey, secretKey, passphrase, fetchFn })` 而非 `new OkxSource({ ... })`
- **AND** `OkxAdapter` 内部直接实例化 `OkxClient`，不再包装 `OkxPlugin`

#### Scenario: 注册 TickFlowAdapter 替代 TickFlowSource
- **WHEN** CLI 调用 `SyncManager.registerSource('TICKFLOW', factory)`
- **THEN** 工厂函数返回 `new TickFlowAdapter({ apiKey })` 而非 `new TickFlowSource({ ... })`
- **AND** `TickFlowAdapter` 内部直接实例化 `TickFlowClient`，不再包装 `TickFlowPlugin`

## ADDED Requirements

### Requirement: 代理 fetch 独立模块

代理 fetch 逻辑 SHALL 从 `cli.ts` 提取为 `sources/okx/proxy.ts`，导出 `createProxyFetch(proxyUrl: string): typeof fetch`。

#### Scenario: cli.ts 通过独立模块使用代理
- **WHEN** 系统配置了 `https_proxy` 环境变量
- **THEN** CLI 通过 `createProxyFetch(proxyUrl)` 创建代理 fetch 函数
- **AND** 传递给 `OkxAdapter` 构造函数
- **AND** 代理行为（每请求新 TCP → CONNECT → TLS）与提取前完全一致

### Requirement: 新增/修改文件清单更新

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
