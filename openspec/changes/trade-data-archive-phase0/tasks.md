## 1. proto 契约扩展

- [x] 1.1 在 `src/trading-engine/core/proto/trading-engine.proto` 的 `OrderHistoryInfo` 消息末尾新增 4 个字段（`px` / `category` / `lever` / `exchange`），字段号接续现有 14 之后（15-18）。`px` 用 `string`（Decimal 序列化），`category`/`lever`/`exchange` 均用 `string`。

  验证：`protoc --descriptor_set_out=/dev/null trading-engine.proto` 或 `cargo build -p trading-engine-core` 通过编译。

## 2. Rust struct 与 parser 同步

- [x] 2.1 在 `src/trading-engine/core/src/state/fills.rs` 的 `OrderHistoryInfo` struct 末尾新增 4 字段：`pub px: Decimal`、`pub category: String`、`pub lever: String`、`pub exchange: String`，并补 TSDoc。

  验证：`cargo build -p trading-engine-core` 通过。

- [x] 2.2 在 `src/trading-engine/core/src/broker/okx.rs` 的 `get_orders_history` parser 中，于 `OrderHistoryInfo { ... }` 构造里新增字段映射：`px: parse_decimal_opt(o.get("px").and_then(|v| v.as_str()))`、`category: o.get("category").and_then(|v| v.as_str()).unwrap_or("").to_string()`、`lever: o.get("lever").and_then(|v| v.as_str()).unwrap_or("").to_string()`、`exchange: "OKX".to_string()`（交易所固定为 OKX）。

  验证：`cargo build -p trading-engine-core` 通过；运行 `cargo test -p trading-engine-core` 确认 `okx_broker.rs` 既有测试不受影响。

## 3. TS 类型同步

- [x] 3.1 在 `src/services/live-trading/server/types.ts` 的 `OrderHistoryInfo` 接口末尾新增：`px: string`、`category: string`、`lever: string`、`exchange: string`，并补 TSDoc。

  验证：`pnpm --filter @hon/edgeloop/service-live-trading exec tsc --noEmit` 通过。

## 4. 前端展示

- [x] 4.1 在 `TradingHistoryPage.tsx` 的历史记录表格新增「委托价」列（渲染 `px`，空值显示 `—`）、「订单类别」列（`category`）、「杠杆」列（`Number(lever)` 或 `—`）、「交易所」列（`exchange`）。新增「撤单原因」列，由 `state` 字段映射（`mmp_canceled`/`mmp_canceled` → "MMP 撤单"、`canceled` → "用户撤单"，其余非撤单状态显示 `—`）。

  验证：`pnpm --filter <crypto-web-package> build` 通过；人工访问页面确认新增列渲染。

## 5. 编译与部署

- [x] 5.1 重编译 Rust trading-engine core；重启 live-trading 服务；构建前端 crypto/web。确认 protobuf 生成的 Rust 代码已重新生成（若使用 build.rs 自动生成，cargo build 已覆盖；否则需手动 `protoc` 生成并同步）。

  验证：服务启动无报错；访问 TradingHistoryPage 可见委托价、订单类别、杠杆、交易所、撤单原因列。
