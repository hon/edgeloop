## Why

交易员需要对每笔完整交易（RoundTrip：开仓+加仓+平仓）写"总结/复盘"。总结内容因人而异、因策略而异，系统不应提供固定字段，而应让用户**自建总结模板**（字段由用户自由组合），并对某次完整交易填写总结。设计文档 `docs/superpowers/specs/2026-07-16-dynamic-trade-summary-design.md` 已评审定稿，并拆分为 3 期。本期实现 **Phase A — 后端核心闭环**：后端可端到端自测（curl / 测试脚本），不依赖任何横切改动（鉴权下沉、归档事件发布点均留到 Phase C / 后续优化）。

## What Changes

- 新增 3 张 PostgreSQL 表（在 `services/trading` 聚合进程内幂等建表，仿 `pretrade.ts`，无独立迁移文件）：
  - `round_trips`（一次完整交易：开仓+加仓+平仓的聚合落库实体）
  - `summary_templates`（用户自建的总结模板，字段定义存 JSONB）
  - `summaries`（某次 RoundTrip 的具体总结，作答存 JSONB，带模板快照防漂移）
- 新增 `RoundTripSettler` 后台任务：定时轮询 `trade_fills` 做差量聚合（首版不依赖事件发布点），当某 `instrument_id + side` 净持仓归零时结算一条 `closed` RoundTrip。
- 新增 `Summary` 服务路由模块（`/api/summary/*`）：模板 CRUD + 总结 CRUD + RoundTrip 列表查询，owner 从 `DEFAULT_USER_ID` 注入（鉴权留 Phase C）。
- 新增后端 `FieldTypeRegistry`：7 种内置字段类型（text / number / select / score / tags / date / multi-select）的类型校验，写总结时服务端强制按模板 `fields` 校验 `answers` 合法性。
- 测试：聚合单测（开仓→加仓→平仓生成 closed RoundTrip、部分平仓不结算、净持仓 >0 不结算反例）、JSONB 7 种类型往返、字段校验返回 400。

## Capabilities

### New Capabilities
- `services--trading--summary-core`: 交易总结后端核心闭环——三表幂等建表、RoundTrip 定时轮询结算器、Summary 模板/总结 CRUD 路由、后端 FieldTypeRegistry 类型校验。Phase A 无鉴权，trader_id 由 DEFAULT_USER_ID 注入。

### Modified Capabilities
<!-- 无既有 spec 级行为变更 -->

## Impact

- **代码**：`src/services/trading/server/` 新增 `summary.ts`（CRUD 路由 + 建表）、`round-trip-settler.ts`（结算器 + FieldTypeRegistry）、`index.ts` 注册新路由模块与启动 settler 后台任务。
- **数据库**：`services/trading` 进程私有 3 张新表（round_trips / summary_templates / summaries），随服务启动幂等自动建表。settler 只读 `trade_fills` / `trade_orders`（既有归档表，instrument_id UUID 同源）。
- **依赖**：复用既有 `postgres` 连接（同进程同池），无新增第三方依赖。
- **不涉及的横切改动**：鉴权下沉（shared/ auth 模块）属 Phase C；归档链路事件发布点属后续优化，本期不实现。
- **服务粒度**：summary 作为 `services/trading` 聚合进程内的路由模块（非独立进程），与 §2.2 服务粒度规则一致。
