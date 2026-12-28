# 市场数据包规范 — 增量修改

## Purpose

`@hon/edgeloop/market-data` 包的导出结构契约。

## Requirements

### Requirement: 包导出结构

包 `@hon/edgeloop/market-data` SHALL 通过单一入口 `index.ts` 导出以下内容：

- `LocalDataStore` 类
- `QueryOptions` 接口
- `SyncStatus` 接口

#### Scenario: 导入新导出结构
- **WHEN** consumer 项目 `import { LocalDataStore } from '@hon/edgeloop/market-data'`
- **THEN** 获取可实例化的 `LocalDataStore` 类
- **AND** 不再导出 `DataSourcePlugin`、`Registry`、`createSource`
