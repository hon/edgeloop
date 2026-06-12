# 市场数据包规范 — 增量修改

## REMOVED Requirements

### Requirement: 包导出结构（原）
**Reason**: `DataSourcePlugin` 接口和 `Registry` 已被 `LocalDataStore` 替代。

**Migration**: 消费者直接使用 `LocalDataStore` 替代 `DataSourcePlugin`：
```typescript
// 旧方式
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
const plugins: Record<string, DataSourcePlugin> = {}
plugins[plugin.id] = plugin

// 新方式
import { LocalDataStore } from '@hon/trading-agents/market-data'
const store = new LocalDataStore(dbPath)
```

## MODIFIED Requirements

### Requirement: 包导出结构

包 `@hon/trading-agents/market-data` SHALL 通过单一入口 `index.ts` 导出以下内容：

- `LocalDataStore` 类
- `QueryOptions` 接口
- `SyncStatus` 接口

#### Scenario: 导入新导出结构
- **WHEN** consumer 项目 `import { LocalDataStore } from '@hon/trading-agents/market-data'`
- **THEN** 获取可实例化的 `LocalDataStore` 类
- **AND** 不再导出 `DataSourcePlugin`、`Registry`、`createSource`

## REMOVED Requirements

### Requirement: RxJS 依赖
**Reason**: `subscribe`/`unsubscribe` 方法在 `DataSourcePlugin` 被移除后不再需要 `rxjs`。

**Migration**: 实时数据路径不在本重构范围，未来实时通道将独立于 `market-data` 包。
