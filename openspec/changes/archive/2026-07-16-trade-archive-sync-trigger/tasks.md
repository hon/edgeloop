# Tasks: trade-archive-sync-trigger

## 1. CLI 子命令（2D.1）
- [x] 1.1 扩展 `CliArgs.command` 联合类型，新增 `sync:fills` / `sync:orders` / `sync:server`
- [x] 1.2 `parseArgs()` 增加 `sync:fills` / `sync:orders` / `sync:server` case（位置参数识别）
- [x] 1.3 `main()` 增加三个分支：
  - `sync:fills`：初始化 Writer + ArchiveService + client，调 `syncFills`，打印写入行数，退出
  - `sync:orders`：同上调 `syncOrders`
  - `sync:server`：启动 `trigger-server`（await，常驻，SIGINT/SIGTERM 释放资源）

## 2. 触发 server（2D.2）
- [x] 2.1 新建 `src/data-storage/sync-engine/src/archive/trigger-server.ts`，用 `node:http` 起 server
- [x] 2.2 实现 `POST /trigger`：解析 body `{type}`，校验，调 `ArchiveService.syncFills/syncOrders`，返回 JSON
- [x] 2.3 端口从 `ARCHIVE_SYNC_PORT ?? 3100` 读取；server 内启动频率限制计数器的定时清零
- [x] 2.4 导出 `startTriggerServer()` 供 CLI 调用
- [x] 2.5 在 `index.ts` 导出 `startTriggerServer`

## 3. 频率限制（2D.4）
- [x] 3.1 `archive-service.ts` 加 `ARCHIVE_SYNC_RATE_LIMIT` 常量（默认 600/分钟）
- [x] 3.2 `ArchiveService` 加进程级计数 `syncCallCount` 与 `RateLimitError`
- [x] 3.3 `syncFills` / `syncOrders` 入口累加计数，超阈值抛 `RateLimitError`
- [x] 3.4 提供 `resetRateLimit()`（server 内启动 setInterval 清零）

## 4. 前端 best-effort 触发 + 去重（2D.2 / 2D.3）
- [x] 4.1 新建 `src/apps/crypto/web/src/api/archive-sync.ts`：`triggerArchiveSync(type)` + sessionStorage 去重
- [x] 4.2 history 页 `fetchOrdersHistory` 发起时调用 `triggerArchiveSync('orders')`
- [x] 4.3 ledger 页 `fetchFills` 发起时调用 `triggerArchiveSync('fills')`
- [x] 4.4 `vite.config.ts` 加 `/api/archive-sync` proxy → `localhost:3100`

## 5. 测试
- [x] 5.1 `archive-service.test.ts` 加频率限制触发/不触发用例（mock client）
- [x] 5.2 `trigger-server.test.ts` 加 `POST /trigger` 合法/非法 type 响应用例
- [x] 5.3 前端去重单测（`archive-sync.test.ts`）

## 6. 文档与边界
- [x] 6.1 `sync-engine/README.md` 补充 `sync:fills` / `sync:orders` / `sync:server` 用法 + cron 示例
- [x] 6.2 部署文档/README 标注生产网关需加 `/api/archive-sync` 路由（不在代码范围，仅标注）
- [x] 6.3 确认无新增对 `services/live-trading` 的 import（arch-guardian 后续校验）
