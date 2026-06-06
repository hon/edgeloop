## Context

项目已搭建 pnpm workspace monorepo，包含 core-types（`@hon/trading-agents-types`）和 market-data（`@hon/trading-agents/market-data`）两个包。market-data 定义了 `DataSourcePlugin` 接口和 `Registry` 注册机制，但尚无具体数据源实现。

需要接入 A 股行情数据。选定 TickFlow 作为数据源——免费层提供日K线和标的元数据，付费层提供分钟K线和 WebSocket 实时行情。

## Goals / Non-Goals

**Goals:**
- 新建 `packages/market-data-plugin-tickflow/` 包，实现 `DataSourcePlugin` 接口
- `TickFlowClient` 封装 TickFlow REST API（`/v1/klines`、`/v1/instruments`）
- 免费层可用：查询标的列表、拉取日K线历史数据
- 可注册到 `registry` 并正常调用
- 单元测试覆盖客户端、数据映射、插件方法

**Non-Goals:**
- 不实现分钟K线（60min 等）——需付费层
- 不实现 WebSocket 实时行情——需付费层
- 不实现 `fetchHistorical()` 的 `trade` / `quote` / `orderbook` query type——TickFlow 不支持
- 不实现财务数据查询

## Decisions

| 决策 | 选择 | 理由 |
|------|------|------|
| 架构模式 | **Client 抽象层 + Plugin 适配层** | Client 独立封装 HTTP 逻辑，可单独测试；Plugin 只做接口适配，未来 WebSocket 也由 Client 统一管理 |
| 包名 | `@hon/trading-agents/market-data-plugin-tickflow` | 遵循 market-data 包命名规范，与 `market-data` 同命名空间 |
| 数据映射 | **列式 → 行式转换** | TickFlow 返回紧凑列式格式（`{ timestamp: [], open: [] }`），映射为 `Candle[]` |
| 免费层错误处理 | **暴露明确错误信息** | 调用付费接口时抛出清晰提示，引导用户配置 apiKey |
| HTTP 客户端 | **原生 fetch** | Node.js 18+ 内置，无需额外依赖 |

## Risks / Trade-offs

- [TickFlow 免费层接口可能变更] → Client 层统一封装，接口变更只需改 Client
- [分钟K线仅近一年历史] → 长周期回测用日K线，分钟级回测需确认是否满足需求
- [TickFlow 较新（2025年末发布）] → 核心功能稳定，但需关注服务可持续性
