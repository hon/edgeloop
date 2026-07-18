## Why

`sync:orders` 在将 OKX 历史订单写入 `trade_orders` 时，对 `cTime`/`uTime` 直接调用 `new Date(o.cTime)`。当某条订单的 `cTime`/`uTime` 为缺失（`undefined`）、空串或非法值时，`new Date()` 产生 `Invalid Date`，postgres.js 序列化阶段 `Date.toISOString()` 抛 `RangeError: Invalid time value`，导致**整个批量 INSERT 崩溃**——一条脏数据就让全量订单同步失败（7/18 验证因而受阻）。

## What Changes

- 将 `syncOrders` 中的时间字段构造改为防御性解析：用 `Number()` 转换 OKX 毫秒字符串，`NaN`/非法值回退为 `null`（不写入该时间，而非崩溃）。
- `u_time` 同理：`o.uTime ? new Date(Number(o.uTime)) : null`，且 `Number()` 失败也转 `null`。
- 新增单元测试用例覆盖"脏时间字段不崩溃、合法字段正确解析"场景。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `data-storage--sync-engine--trade-archive-orders`：写入健壮性要求补充——订单时间字段缺失/非法时不得使批量同步中断，应跳过该时间值（置 `null`）并继续。

## Impact

- 修改文件：`src/data-storage/sync-engine/src/archive/archive-service.ts`（`syncOrders` 方法，约 line 302-303）
- 测试文件：`src/data-storage/sync-engine/test/archive-service.test.ts`（新增脏时间用例）
- 影响范围：`syncOrders` 是归档全量订单同步入口（被 `trigger-server.ts`、`cli.ts` 调用），修复后全量同步不再因单条脏数据崩溃。
- 依赖：无新增依赖。
