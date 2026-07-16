# data-storage--sync-engine--trade-archive-trigger Specification

## Purpose
定义 `trade_fills` / `trade_orders` 归档同步的触发机制（ADR-005 的 2D 项）：常驻 cron 子命令（主路径）与页面访问 best-effort 触发（补充），保证 2 天窗口内必同步。本 spec 与 `data-storage--sync-engine--trade-archive-sync`（同步原语）互补——后者定义「怎么写」，本 spec 定义「何时触发」。

## Requirements

### Requirement: CLI 提供归档同步子命令
`sync-engine` CLI SHALL 提供 `sync:fills` 与 `sync:orders` 两个子命令，分别复用 `Writer` + `TradingEngineArchiveClient` + `ArchiveService` 执行一次 `syncFills` / `syncOrders` 后退出，供外部 cron 周期调用。命令 MUST 在成功时退出码 0、失败时非 0。

#### Scenario: 同步成交明细
- **WHEN** 执行 `node cli.ts sync:fills`
- **THEN** 初始化 PG 连接与 gRPC 客户端，调用 `ArchiveService.syncFills`，打印写入行数，进程退出码 0

#### Scenario: 同步历史订单
- **WHEN** 执行 `node cli.ts sync:orders`
- **THEN** 调用 `ArchiveService.syncOrders`，打印写入行数，进程退出码 0

#### Scenario: 同步失败
- **WHEN** gRPC 或 PG 不可达
- **THEN** 打印错误并以非 0 退出码结束，不静默成功

### Requirement: 归档同步触发 HTTP server
`sync-engine` CLI SHALL 提供 `sync:server` 子命令，启动一个极简 HTTP server（基于 `node:http`，不引入额外 HTTP 框架），监听 `POST /trigger` 接收 `{ "type": "fills" | "orders" }`，内部复用 `ArchiveService` 执行对应同步并返回 `{ "written": number }`。端口从 `ARCHIVE_SYNC_PORT`（默认 3100）读取。

#### Scenario: 合法触发 fills
- **WHEN** `POST /trigger` body 为 `{ "type": "fills" }`
- **THEN** 调用 `ArchiveService.syncFills`，返回 200 与 `{ "written": <行数> }`

#### Scenario: 合法触发 orders
- **WHEN** `POST /trigger` body 为 `{ "type": "orders" }`
- **THEN** 调用 `ArchiveService.syncOrders`，返回 200 与 `{ "written": <行数> }`

#### Scenario: 非法 type
- **WHEN** `POST /trigger` body 的 `type` 非 `fills` / `orders`
- **THEN** 返回 400 且 body 含错误信息

#### Scenario: 同步失败
- **WHEN** 内部同步抛错
- **THEN** 返回 500 且 body 含错误 message，server 不崩溃

### Requirement: 页面访问 best-effort 触发归档同步
前端 SHALL 在历史交易记录页发起 `fetchOrdersHistory`、交易台账页发起 `fetchFills` 时，fire-and-forget 调用 `POST /api/archive-sync/trigger` 触发对应类型同步；请求失败 MUST 静默忽略，不阻塞主查询、不改变 loading 状态。

#### Scenario: 历史页触发 orders 同步
- **WHEN** 用户进入历史交易记录页并触发 `fetchOrdersHistory`
- **THEN** 页面 fire-and-forget `POST /api/archive-sync/trigger` body `{ "type": "orders" }`

#### Scenario: 台账页触发 fills 同步
- **WHEN** 用户进入交易台账页并触发 `fetchFills`
- **THEN** 页面 fire-and-forget `POST /api/archive-sync/trigger` body `{ "type": "fills" }`

#### Scenario: 触发失败不影响主流程
- **WHEN** `/api/archive-sync/trigger` 返回错误或网络失败
- **THEN** 主查询 `fetchOrdersHistory` / `fetchFills` 正常返回，错误被静默吞掉

### Requirement: 页面触发去重
前端 best-effort 触发 SHALL 在同 session 内对每个 `type` 只触发一次，使用 `sessionStorage` 标记已触发状态，避免重复请求。

#### Scenario: 同 session 重复进入页面
- **WHEN** 用户在同一 session 内多次进入历史交易记录页
- **THEN** `orders` 类型同步仅触发一次（后续 skip）

#### Scenario: fills 与 orders 独立计数
- **WHEN** 台账页触发 `fills`、历史页触发 `orders`
- **THEN** 两者各自独立去重，互不干扰

### Requirement: 归档同步频率限制
`ArchiveService` SHALL 在进程内对 `syncFills` / `syncOrders` 调用计数，当每分钟累计调用超过阈值（默认 600，常量 `ARCHIVE_SYNC_RATE_LIMIT` 可配）时抛出限流错误，由 CLI / server 捕获记日志而非崩溃。

#### Scenario: 未超阈值
- **WHEN** 每分钟内调用次数 ≤ 阈值
- **THEN** `syncFills` / `syncOrders` 正常执行

#### Scenario: 超阈值
- **WHEN** 每分钟内累计调用超过阈值
- **THEN** 后续调用抛出限流错误，调用方记日志但不退出/崩溃

### Requirement: 依赖边界合规
触发机制实现 MUST NOT 使 `data-storage` 层 import `services/live-trading` 或 `@hon/edgeloop/live-trading` 任何模块；前端 MUST NOT import `sync-engine` 包，仅通过 HTTP 交互。

#### Scenario: 静态依赖检查
- **WHEN** 静态检查 sync-engine 与前端 import 图
- **THEN** 无上层→下层反向依赖、无前端直接依赖 sync-engine 包
