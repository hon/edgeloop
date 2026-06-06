## 1. 包脚手架创建

- [x] 1.1 创建 `packages/market-data-okx-plugin/` 目录结构（`src/`, `package.json`, `tsconfig.json`, `tsup.config.ts`）
- [x] 1.2 配置 `package.json`，添加依赖 `rxjs`、`@hon/trading-agents-types`、`@hon/trading-agents/market-data`
- [x] 1.3 配置 `tsup.config.ts`（dts: true, cjs+esm）
- [x] 1.4 安装依赖

## 2. OKX 类型定义

- [x] 2.1 定义 `OkxClientConfig`、`GetCandlesParams`、`OkxCandleRow` 类型

## 3. 数据映射实现 (TDD)

- [x] 3.1 编写测试：`parseSymbol`、`intervalToOkxBar`、`okxCandleRowToCandle`
- [x] 3.2 实现映射函数

## 4. OkxClient 实现 (TDD)

- [x] 4.1 编写测试：默认/自定义 baseUrl、HMAC 签名头、成功/错误响应
- [x] 4.2 实现 `OkxClient.sign()` — HMAC-SHA256 签名
- [x] 4.3 实现 `OkxClient.request()` — 通用 HTTP 请求封装
- [x] 4.4 实现 `OkxClient.getCandles()` — K 线查询
- [x] 4.5 实现 `OkxClient.getInstruments()` — 合约列表查询

## 5. OkxPlugin 实现 (TDD)

- [x] 5.1 测试：插件 ID、connect/disconnect、availableSymbols、fetchHistorical、subscribe/unsubscribe
- [x] 5.2 实现 `OkxPlugin` 实现 `DataSourcePlugin` 接口

## 6. 包入口与集成测试

- [x] 6.1 创建 `src/index.ts` 统一导出
- [x] 6.2 编写集成测试（需环境变量 OKX_API_KEY 等）
- [x] 6.3 类型检查和构建验证
