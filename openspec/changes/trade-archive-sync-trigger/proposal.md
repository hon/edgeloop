# Proposal: trade-archive-sync-trigger

## 变更摘要

为 `trade_fills` / `trade_orders` 归档同步补齐**触发机制**（ADR-005 中 2D 项）。
当前 `ArchiveService.syncFills` / `syncOrders` 已具备「取数→解析→幂等写入」原语（见 spec `data-storage--sync-engine--trade-archive-sync`），但**没有任何定时或事件驱动去调用它们**。本变更补上两层触发，保证 2 天窗口内必同步：

1. **常驻 cron（主路径）**：`sync-engine` CLI 新增 `sync:fills` / `sync:orders` 子命令，由外部 cron 周期调用（fills 每小时、orders 每日）。
2. **页面访问 best-effort（补充）**：前端在历史交易记录页 / 交易台账页发起查询时，fire-and-forget 触发一次归档同步；sync-engine 起一个极简 HTTP server（`sync:server`）承接该请求，前端经 `/api/archive-sync` 前缀调用（沿用现有 vite proxy 模式）。

## 为什么

- ADR-005 核心约束：`trade_fills` 须每 2 天窗口内同步（OKX 成交明细留存上限）。无触发 = 永远不同步。
- 用户浏览交易记录/台账页面时，期望看到的是已含最近成交的完整数据；页面触发可在无 cron 环境下（dev）也保证数据新鲜度。
- 主路径仍是 cron（稳定、可观测），页面触发只是补充，失败静默不影响主流程。

## 方案取舍（已与用户确认）

| 选项 | 内容 | 决策 |
|------|------|------|
| A | live-trading 在 `/api/trade/archive-sync` 加路由调 ArchiveService | ✗ 违反 ADR-005 依赖方向（上层调下层） |
| B1 | sync-engine 自带轻量 server，前端经 `/api` 前缀调用 | ✓ **选定** |
| B2 | 前端直接调 gRPC | ✗ 浏览器无 gRPC |

**B1 落地形态（已确认）**：
- sync-engine 用 `node:http` 起极简 server（不引 Fastify，保持 `@types/node` 依赖精简）。
- 前端 `fetch('/api/archive-sync/trigger', {method:'POST', body:{type}})` fire-and-forget + `useRef`/`sessionStorage` 去重。
- `vite.config.ts` 加 `/api/archive-sync` proxy 规则（dev 可用；生产网关路由文档标注，不在本次代码范围）。
- 频率限制用 `ArchiveService` 内进程级简单计数器 + 阈值常量（不引令牌桶库，归档节奏慢）。

## 影响范围

- `src/data-storage/sync-engine/src/cli.ts`：扩展 `CliArgs.command`，新增 3 个子命令解析与执行分支。
- `src/data-storage/sync-engine/src/archive/archive-service.ts`：加进程级调用计数 + 退避（频率限制）。
- `src/data-storage/sync-engine/src/archive/trigger-server.ts`（新）：`node:http` 极简 server。
- `src/apps/crypto/web/vite.config.ts`：加 `/api/archive-sync` proxy。
- 前端 history 页（`fetchOrdersHistory`）、ledger 页（`fetchFills`）：加 best-effort 触发 + 去重。
- 测试：`archive-service` 频率限制单测；server / 前端去重轻量单测。

## 依赖边界合规

- sync-engine 内部自洽（CLI + server + ArchiveService 全在 `data-storage` 层），不 import `services/live-trading` ✓ 符合 ADR-005。
- 前端只发 HTTP，不 import sync-engine 包 ✓。
