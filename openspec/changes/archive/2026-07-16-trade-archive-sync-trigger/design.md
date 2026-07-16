# Design: trade-archive-sync-trigger

## 上下文

`ArchiveService`（`src/data-storage/sync-engine/src/archive/archive-service.ts`）已实现：
- `syncFills(client, now)` — 拉最近 2 天成交，幂等写 `trade_fills`
- `syncOrders(client, now)` — 拉最近 30 天订单，幂等 upsert `trade_orders`
- 构造需注入已初始化的 `Writer`；gRPC 客户端为 `TradingEngineArchiveClient`（构造可传 address，默认连 Rust `trading-engine`）

CLI（`cli.ts`）现有命令：`sync` / `status` / `auto`，无归档相关入口。
前端 API base 为相对路径 `/api`，经 `src/apps/crypto/web/vite.config.ts` proxy 分发。

## 设计决策

### D1. CLI 子命令（2D.1）
扩展 `CliArgs.command` 联合类型为 `'sync' | 'status' | 'auto' | 'sync:fills' | 'sync:orders' | 'sync:server'`。
- `sync:fills` / `sync:orders`：复用 `createWriter()` + `TradingEngineArchiveClient` + `ArchiveService`，跑一次即退出。由外部 cron 调用（本项目不内置 scheduler，cron 在编排层）。
  - 退出码：成功 0；gRPC/PG 失败非 0（供 cron 告警）。
- `sync:server`：起 `trigger-server`，常驻监听（见 D2）。

### D2. 页面触发 server（2D.2）
- 新文件 `src/data-storage/sync-engine/src/archive/trigger-server.ts`。
- 用 `node:http` 起极简 server（**不引 Fastify**，保持依赖精简，符合 ponytail）。
- 路由：`POST /trigger`，body `{ "type": "fills" | "orders" }`。
  - 校验 type；非法返回 400。
  - 内部懒初始化 `Writer` + `TradingEngineArchiveClient` + `ArchiveService`（server 生命周期内复用）。
  - 调 `svc.syncFills/syncOrders`，返回 `{ "written": number }`；失败返回 500 + 错误信息。
- 端口：从 `process.env.ARCHIVE_SYNC_PORT ?? 3100` 读取（不与现有服务冲突）。
- 进程级调用计数（见 D4）在 `ArchiveService` 内，server 无需额外处理。

### D3. 前端 best-effort 触发 + 去重（2D.2 / 2D.3）
- 新建 `src/apps/crypto/web/src/api/archive-sync.ts`：
  - `triggerArchiveSync(type: 'fills' | 'orders')`：fire-and-forget `fetch('/api/archive-sync/trigger', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({type})})`，`.catch(() => {})` 静默吞错。
  - 去重：模块级 `sessionStorage` 键 `archive-sync:{type}` 标记本 session 已触发；触发前检查，已触发则 skip。
- 调用点：
  - history 页 `fetchOrdersHistory` 发起时 → `triggerArchiveSync('orders')`
  - ledger 页 `fetchFills` 发起时 → `triggerArchiveSync('fills')`
- 不改现有 loading 状态机；best-effort 不阻塞主查询。

### D4. 频率限制（2D.4）
- `ArchiveService` 加进程级计数器 `syncCallCount` + 时间窗 + 阈值常量 `ARCHIVE_SYNC_RATE_LIMIT`（默认 600/分钟，留 OKX 余量；archive 模块已有 `TokenBucket` 在 `http/rate-limit.ts` 但那是 K 线 client 用，归档节奏慢，简单计数足够，ponytail）。
- 超阈值时 `syncFills/syncOrders` 抛 `RateLimitError`（新类型，或复用 `Error` + 特定 message），由 CLI/server 捕获记日志不崩溃。
- 计数在每次 `syncFills/syncOrders` 调用时累加；`setInterval` 每分钟清零（server 内启动，CLI 单次运行无所谓）。

### D5. vite proxy
- `vite.config.ts` 加：
  ```ts
  '/api/archive-sync': { target: 'http://localhost:3100', changeOrigin: true },
  ```
- 生产网关路由：不在本次代码范围，于 README/部署文档标注（见 tasks）。

## 依赖与边界
- sync-engine 内部自洽，不 import `services/live-trading` ✓ ADR-005。
- 前端只发 HTTP，不 import sync-engine 包 ✓。
- `trigger-server` 与现有 `SyncManager` 无关，独立路径。

## 测试策略
- `archive-service.test.ts`：频率限制触发/不触发各一例（注入 `now` 与可控 client mock）。
- `trigger-server.test.ts`（轻量）：`POST /trigger` 合法/非法 type 响应码 + 调用 `syncFills` 一次。
- 前端去重：可选 `renderHook` 单测验证 sessionStorage 去重（轻量，可省略）。
- 不引新测试框架，沿用 Vitest。
