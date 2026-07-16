## Context

Phase 0–2 已完成：OKX 成交/订单经 `sync-engine`（`ArchiveService` + 自有 gRPC 客户端）归档到本地 PG 的 `trade_fills` / `trade_orders`，由常驻 cron（`sync:fills`/`sync:orders`）和页面 best-effort 触发（`/api/archive-sync/trigger` → `sync:server`）补齐。前端当前仍直连 `EngineClient`（`/api/trade/fills`、`/api/trade/orders-history`）实时查 OKX，存在加载延迟与偶发失败。

现状约束：
- `live-trading` 服务是独立的 Fastify 进程，**当前无 PG 连接**，仅持有 `TradingEngineClient`（gRPC）。
- `trade_fills` / `trade_orders` 存 `instrument_id`（UUID，FK→`instruments.id`），**不冗余 OKX `instId` 字符串**；读取时需 JOIN `instruments` 还原 `instId` / `symbol`。
- 前端页面已用 `useGridEngine` / `useState` 模式，且已调用 `triggerArchiveSync('fills'|'orders')` 做 best-effort 后台补齐。

## Goals / Non-Goals

**Goals:**
- 前端读取本地 PG 归档，加载不再依赖 OKX 实时 API。
- 归档 API 响应字段与现有 `/api/trade/*` 保持一致，前端仅换 endpoint（最小改动）。
- 冷启动/数据缺失时优雅降级到实时 API，展示「同步中」状态。

**Non-Goals:**
- 不新建数据源插件或 broker 层 trait（沿用现有 `ArchiveService` 与 `instruments` 真相源）。
- 不改动 `sync-engine` 的同步管线（Phase 2 已完成）。
- 不做分页/无限滚动重写（沿用现有 limit 拉取）。

## Decisions

### D1：归档 API 放在 `live-trading` 服务，注入 `sql` 客户端
沿用 `services/trading/server/strategies.ts` 的既有模式：通过 Fastify plugin `opts` 注入 postgres.js `sql` 客户端，而非在路由内自建连接池。
- **选择理由**：与项目既有 `strategies.ts` / `pretrade.ts` 注入式一致，避免重复连接池；`live-trading` 是上层服务，读 PG 合规（`apps → data-storage` 方向允许，且此处只读 `trade_*` 表，不 import `sync-engine` 代码）。
- **替代方案**：在 `sync-engine` 暴露 HTTP 读取接口，由 `live-trading` 代理。否决：增加一跳网络 + 新进程，Phase 3 范围为「前端切数据源」，最小改动优先。

### D2：响应结构对齐现有 Reply
`/api/archive/fills` 返回 `{ fills: [...] }`，`/api/archive/orders` 返回 `{ orders: [...] }`，字段名与 `FillsReply` / `OrdersHistoryReply` 一致（`instId`、`fillPx`、`fillQty`、`fillTime`、`orderId`、`sz`、`fillSz`、`avgPx`、`state`、`cTime`、`pnl`、`fillFee`、`px`、`category`、`lever`、`exchange` 等）。前端仅替换 fetch URL，映射逻辑不变。
- **JOIN 还原 instId**：`SELECT ... , i.symbol || CASE i.instrument_type WHEN 'perpetual' THEN '-SWAP' ... END AS instId FROM trade_fills f JOIN instruments i ON i.id = f.instrument_id`。ponytail：用 `instruments` 的 `symbol` + `instrument_type` 反推 OKX `instId` 后缀（`perpetual→-SWAP`），与 `parseInstrument` 对齐；`raw_json` 中本就存了 `okxInstId`，可选直接读 `raw_json->>'okxInstId'` 更稳——**采用 raw_json 取值**，避免反推漂移。

### D3：冷启动降级
页面 fetch 归档接口后，若返回空数组（`fills.length === 0` / `orders.length === 0`）且非「已同步完成」信号，则回退 `EngineClient` 实时 API（`/api/trade/fills` / `/api/trade/orders-history`）并置 `syncing=true` 展示「同步中」。
- **判定**：Phase 2D 已有 best-effort 触发，归档数据通常在访问时已补齐；空结果视为「尚未同步」，降级到实时 API 保证不空白。

### D4：移除 `fillSums` 聚合
PG `trade_orders.fill_sz` 已是成交数量快照，前端直接采用，删除 `fillSums()` 实时聚合函数及其调用。

## Risks / Trade-offs

- **[Risk] live-trading 新增 PG 依赖** → 部署需 `DATABASE_URL` 可用；`index.ts` 仅在该 env 存在时初始化 `sql`，缺失时归档 route 返回 503（不阻断实时交易 API）。
- **[Risk] instId 反推漂移** → 采用 `raw_json->>'okxInstId'` 直接取值（写入时存过 `okxInstId`），避免反推错误。
- **[Risk] 归档数据延迟 2 天窗口** → 降级逻辑兜底实时 API，且 best-effort 触发已补齐；展示「同步中」提示用户。
- **[Risk] 大月数据超 limit** → 沿用现有 `limit=100`，与降级实时 API 行为一致，后续可分页（Non-Goal）。

## Migration Plan

1. `live-trading` 服务注入 `sql`（读 `DATABASE_URL`），新增 2 个只读 route。
2. 前端两个页面切换 endpoint，移除 `fillSums`，加降级态。
3. 部署顺序：先发后端（route 就绪）→ 前端切 endpoint。回滚：前端还原 endpoint 即回到实时 API（route 仍可保留）。

## Open Questions

- 无（Phase 3 范围已由实施计划明确，决策沿用既有模式）。
