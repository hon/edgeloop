## 1. 包脚手架创建

- [x] 1.1 创建 `packages/market-data-plugin-tickflow/` 目录结构（`src/`, `package.json`, `tsconfig.json`, `tsup.config.ts`）
- [x] 1.2 配置 `package.json`，添加依赖 `rxjs`、`@hon/trading-agents-types`、`@hon/trading-agents/market-data`
- [x] 1.3 配置 `tsup.config.ts`（dts: true, cjs+esm）

## 2. TickFlow 响应类型定义

- [x] 2.1 定义 TickFlow K 线响应类型（`CompactKlineData`、`KlinesResponse`）
- [x] 2.2 定义 TickFlow 标的响应类型（`Instrument`、`InstrumentsResponse`）
- [x] 2.3 定义 `KlinesQuery` 接口和 `TickFlowClientConfig` 类型

## 3. TickFlowClient 实现

- [x] 3.1 实现 HTTP 请求封装（`baseUrl`、`x-api-key` 鉴权、错误处理）
- [x] 3.2 实现 `getKlines()` — 查询日K线数据
- [x] 3.3 实现 `getInstruments()` — 查询标的元数据

## 4. 数据映射实现

- [x] 4.1 实现 `CompactKlineData → Candle[]` 转换函数
- [x] 4.2 实现 `Instrument → SymbolDescriptor` 转换函数

## 5. TickFlowPlugin 实现

- [x] 5.1 实现 `connect()` 和 `disconnect()`
- [x] 5.2 实现 `availableSymbols()`
- [x] 5.3 实现 `fetchHistorical()` — 支持 `type: 'candle'`
- [x] 5.4 实现 `subscribe()` 和 `unsubscribe()` — 免费层抛出错误提示
- [x] 5.5 创建 `src/index.ts` 统一导出

## 6. 单元测试

- [x] 6.1 编写 `TickFlowClient` 的单元测试（mock HTTP 请求）
- [x] 6.2 编写数据映射函数的单元测试
- [x] 6.3 编写 `TickFlowPlugin` 的单元测试
- [x] 6.4 验证 `pnpm build --filter @hon/trading-agents/market-data-plugin-tickflow` 可构建通过
