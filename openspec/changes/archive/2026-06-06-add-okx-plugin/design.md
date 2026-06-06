## Context

项目已搭建 pnpm workspace monorepo，包含：
- `core-types`（`@hon/trading-agents-types`）— 定义 `MarketDataEvent`、`HistoricalQuery`、`SymbolDescriptor`、`Candle` 等核心类型
- `market-data`（`@hon/trading-agents/market-data`）— 定义 `DataSourcePlugin` 接口和 `Registry` 注册机制
- `market-data-tickflow-plugin` — 已有的 TickFlow 数据源插件参考实现

需要接入 OKX 永续合约行情数据。OKX 使用 HMAC-SHA256 签名认证访问 REST API。

## Goals / Non-Goals

**Goals:**
- 新建 `packages/market-data-okx-plugin/` 包，实现 `DataSourcePlugin` 接口
- `OkxClient` 封装 OKX REST API（含 HMAC-SHA256 签名）
- 数据映射：OKX 数组格式 → `Candle[]`
- 支持查询永续合约 K 线历史数据
- 支持获取永续合约标的列表
- 可注册到 `registry` 并正常调用
- 单元测试覆盖客户端、数据映射、插件方法
- 集成测试验证真实 API 通信

**Non-Goals:**
- 不实现 WebSocket 实时订阅（v1 版本）
- 不实现除 `candle` 外的 `HistoricalQuery` 类型（`trade`、`quote`、`orderbook`）
- 不实现现货、期货、期权等其他产品类型
- 不做限流队列（v1 版本通过错误传播让调用方感知 429）
- 不实现 apps/server 集成（server 包尚未创建）

## Decisions

| 决策 | 选择 | 理由 |
|------|------|------|
| 架构模式 | **Client 抽象层 + Plugin 适配层** | 与 tickflow-plugin 保持一致；Client 独立封装 HTTP 和签名逻辑，可单独测试 |
| 包名 | `@hon/trading-agents/market-data-okx-plugin` | 遵循 market-data 包命名规范 |
| 符号格式 | **`EXCHANGE:SYMBOL`** 宽松格式，如 `OKX:BTC-USDT-SWAP` | 插件内部通过 `symbol.split(':')[1]` 提取 instId |
| 认证 | **HMAC-SHA256 签名** | OKX 要求所有请求必须签名 |
| HTTP 客户端 | **原生 fetch** | Node.js 18+ 内置，无需额外依赖 |
| K 线周期映射 | **转换大小写** | 标准格式 `1h` → OKX 格式 `1H`（H/D/W 大写） |
| WebSocket 预留 | **subscribe() 抛出明确错误** | v1 暂不支持，但接口已实现，未来可升级 |

## Risks / Trade-offs

- [OKX API 可能有更新] → Client 统一封装，更新只需改 Client
- [限流 20 次/2 秒] → v1 不做限流队列，但通过 429 错误传播让调用方感知；如后续需要可增加
- [API Key 安全] → 用户需通过环境变量传入，不硬编码在代码中
