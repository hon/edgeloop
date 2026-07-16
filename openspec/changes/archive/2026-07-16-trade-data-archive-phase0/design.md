## Context

交易数据归档（ADR-005）的目标是建立从 OKX API → PG 的交易数据归档链路。当前解析管道在 `OrderHistoryInfo` 这一层缺失 `px` / `category` / `lever` / `exchange` 四个字段，导致：

1. 前端历史记录页无法展示委托价、订单类别、杠杆、交易所。
2. 后续 Phase 1 建表、Phase 2 同步服务需要从这些字段派生归档表列（如 `px` 即委托价）。

本次仅做字段透传，不改动任何业务逻辑、状态机或写入链路。

## Goals / Non-Goals

**Goals:**
- 在 proto / Rust struct / Rust parser / TS 类型 四层完整透传 `px`、`category`、`lever`、`exchange` 四字段。
- 前端 `TradingHistoryPage` 展示「委托价」列（来自 `px`）与「撤单原因」列（来自 `state` 映射）。

**Non-Goals:**
- 不新建数据库表（Phase 1 职责）。
- 不实现同步服务（Phase 2 职责）。
- 不改动前端数据源切换（Phase 3 职责）。
- 不改动 `FillInfo` / `get_fills` 链路（本次仅需 orders history 透传）。

## Decisions

1. **字段命名与 OKX 原始键对齐**
   - `px` ← OKX `px` 字段（委托价，限价单专有）。
   - `category` ← OKX `category` 字段（订单类别，如 `normal` / `twap` / `adl` / `mmp`）。
   - `lever` ← OKX `lever` 字段（杠杆倍数，字符串）。
   - `exchange` ← OKX `instType` 不直接对应交易所；本项目交易所固定为 `OKX`（由 BrokerGateway 约定），故 parser 直接填充 `"OKX"`。
   - proto 类型统一用 `string`，与现有 `avg_px` / `sz` 等字段保持一致（Decimal 序列化为字符串）。

2. **撤单原因复用 `state` 字段**
   - OKX `state` 含 `canceled` / `mmp_canceled` 等终态，前端新列「撤单原因」由 `state` 映射展示（如 `mmp_canceled` → "MMP 撤单"），无需新增字段。

3. **不改动 `get_fills` / `FillInfo`**
   - 本次范围仅 `orders-history`。fills 链路字段透传留待后续统一处理。

## Risks / Trade-offs

- [Risk] proto 新增字段后，Rust gRPC 服务端需重新编译生成，否则字段缺失。→ Mitigation：改动后 `cargo build` 校验 trading-engine core，并更新生成的 Rust prost 代码（若使用 build.rs 自动生成则自动，否则手动同步）。
- [Risk] 前端展示 `px` 为限价单专有，市价单为空。→ Mitigation：前端列渲染对空值显示 `—`。
- [Risk] `lever` 为字符串，前端需转换为数字展示。→ Mitigation：前端 `Number(lever)` 解析，非法值显示 `—`。

## Migration Plan

1. 依次修改 proto → Rust struct → Rust parser → TS types → 前端页面。
2. 重新编译 Rust trading-engine core（`cargo build`）。
3. 重新编译/重启 TS live-trading 服务。
4. 前端 crypto/web 重新构建。
5. 验证：访问 TradingHistoryPage 可见委托价、订单类别、杠杆、交易所列。

回滚：纯机械扩展，可直接 git revert 对应文件。
