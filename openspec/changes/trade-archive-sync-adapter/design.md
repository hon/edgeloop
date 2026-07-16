## Context

交易数据归档排期（ADR-005）的 Phase 1 已在 PG 建好三张归档表（`trade_fills` / `trade_orders` / `trade_position_snapshots`），其 `instrument_id` 为 `UUID NOT NULL REFERENCES instruments(id)`。要填满这些表，需要一条 OKX API → PG 的同步链路。Phase 2A 是链路基础：建立 sync-engine 的「自有 gRPC 客户端」+ `ArchiveService` 管线骨架。

**分层约束（硬规则）**：`data-storage`（sync-engine）是下层，其 `package.json` 不能 `import` 上层 `services/live-trading`（否则 arch-guardian 拦截 §5 静态依赖违规）。但两者都需要调 Rust `trading-engine` 的 `get_fills` / `get_orders_history`。解法：**复用 `trading-engine/core/proto/trading-engine.proto` 作为契约**（proto 是跨层共享契约，非上层代码），并在 sync-engine 内**参考** `EngineClient` 实现**自有** gRPC 客户端。

**现状盘点**：
- proto 契约已含 `GetFills` / `GetOrdersHistory` 完整字段（含 `px` / `category` / `lever`）。
- `Writer`（PgWriter）已提供 `insertInstruments()`（ON CONFLICT (exchange, symbol) DO NOTHING）与 `getSql()`（暴露 postgres.js 实例供自定义查询）。
- `instruments` 表（002）PK 为 `UUID DEFAULT gen_random_uuid()`，唯一键 `(exchange, symbol)`。
- sync-engine 当前依赖：`postgres` / `rxjs` / `dotenv` / `execa` + `@hon/edgeloop-types`，**未声明 grpc 依赖**。

## Goals / Non-Goals

**Goals:**
- 在 sync-engine 内新增 `archive/` 模块，含自有 gRPC 客户端（封装 `getFills` / `getOrdersHistory`）。
- `ArchiveService` 实现「instId 解析 → instruments 查/upsert → 取 UUID → 映射 PG 行」管线核心，PG 连接复用现有 `Writer`。
- 保证 `instruments` FK 永不悬空（查不到则最小 upsert）。
- 在 `index.ts` 导出，供 2B/2C 复用。

**Non-Goals:**
- fills / orders 的具体字段映射与 upsert 逻辑（属 2B / 2C，本次只建骨架与解析/查表原语）。
- 触发机制（属 2D）。
- 前端切数据源（属 Phase 3）。
- 不新建 broker 层 trait（已有 `BrokerGateway` 抽象，gRPC 直接调 Rust 即可）。

## Decisions

### D1：自有 gRPC 客户端，复用 proto 契约，不 import 上层
- **选择**：`archive/engine-client.ts` 独立加载 `trading-engine.proto`（路径相对 `trading-engine/core/proto/`），参考 `live-trading/server/engine-client.ts` 实现 `withTimeout` + `fromSnake` 模式。
- **理由**：依赖规则禁止下层 import 上层；proto 是共享契约层，复用不违规。自有客户端避免把 live-trading 拉进 sync-engine 依赖图。
- **替代**：import `EngineClient` → 违反 §5，被 arch-guardian 拦截；HTTP 直调 Rust → Rust 只暴露 gRPC，无 REST。
- **ponytail 简化**：不注入 trace interceptor（即不引入 `@hon/edgeloop/telemetry` 依赖）。sync-engine 现有依赖画像中无任何包引用 telemetry，为保持依赖图干净、避免引入需预构建的跨包产物，gRPC 调用以空 `Metadata` 进行——Rust tonic server 接受无 metadata 请求，功能等价。若后续需要跨进程 trace 链路，再显式声明 `@hon/edgeloop/telemetry` 依赖。

### D2：sync-engine 显式声明 grpc 依赖
- **选择**：在 `src/data-storage/sync-engine/package.json` 增加 `@grpc/grpc-js` 与 `@grpc/proto-loader`（pnpm 严格模式，未声明无法解析；store 中已存在对应版本，仅补充声明）。
- **理由**：若不声明，tsx 运行时 / 构建会报模块找不到。

### D3：instId 解析规则
- **选择**：OKX `instId` 形如 `PUMP-USDT-SWAP` / `BTC-USDT` / `ETH-USD-FUTURES`。`instrument_type` 由后缀推断（`SWAP`→`perpetual`，`FUTURES`→`future`，`OPT`→`option`），**无后缀的现货（如 `BTC-USDT`）默认 `spot`**（OKX 现货 instId 不带后缀标识，这是 OKX 规律）。`symbol` 为去掉后缀标识后的主体，`exchange` 固定 `OKX`，`market_type` 固定 `crypto`。
- **理由**：归档表与 instruments 表需要干净的 `(symbol, instrument_type)` 维度；OKX 永续合约占绝大多数。
- **替代**：直接存原生 `instId` 字符串 → 违反 lesson-035（应 FK 引用真相源，不冗余字符串）。

### D4：instruments 查/upsert 原语
- **选择**：`ArchiveService.resolveInstrumentId(instId)`：
  1. `SELECT id FROM instruments WHERE exchange='OKX' AND symbol=<symbol>`；
  2. 命中返回 `id`；未命中则 `INSERT INTO instruments (exchange, symbol, market_type, instrument_type, status, metadata, created_at) VALUES (...) ON CONFLICT (exchange, symbol) DO NOTHING RETURNING id`；仍空（并发竞态）再查一次。
- **理由**：保证 FK 永不悬空；最小行 upsert 复用 002 表的唯一键幂等。
- **替代**：每次先 insert 再 select → 多一次写；当前方案读优先更省。

### D5：PG 连接复用
- **选择**：`ArchiveService` 持有 `Writer` 实例，经 `writer.getSql()` 执行查询与 upsert；不新建连接池。
- **理由**：复用现有 `DbWriter` 接口与 postgres.js 连接，符合"PG 连接复用 sync-engine 现有 writer"要求。

## Risks / Trade-offs

- **[Risk] instId 后缀推断不完全覆盖 OKX 全品类（如期权 `OPT`）** → Mitigation：默认回退 `perpetual`，并在 `metadata` 中保留原始 `instId`，后续可按需扩展解析。
- **[Risk] gRPC 客户端与 live-trading 实现漂移**（proto 升级时两处都要改） → Mitigation：注释标注"参考 EngineClient，契约同源 trading-engine.proto"，proto 为唯一真相源。
- **[Risk] instruments upsert 并发竞态** → Mitigation：ON CONFLICT DO NOTHING + RETURNING 后仍空则回查，幂等安全。
- **[Trade-off] 自有客户端增加约 120 行代码**（vs import 0 行） → 换取依赖层级合规，arch-guardian 不拦截。

## Migration Plan

- 仅新增模块 + 导出，无破坏性变更。
- 部署：sync-engine 包需 `pnpm install`（新增 grpc 依赖声明）后无需重建其他包；`ArchiveService` 由 2B/2C 的 CLI 命令实例化，本次不接 CLI。
- 回滚：删除 `archive/` 目录与 `index.ts` 导出即可，不影响现有 K 线同步。

## Open Questions

- 无。2B/2C 将消费本变更的 `ArchiveService` 与 `TradingEngineArchiveClient`。
