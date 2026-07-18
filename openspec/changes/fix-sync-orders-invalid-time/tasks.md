## 1. 修复实现

- [ ] 1.1 在 `archive-service.ts` 的 `syncOrders` 中提取防御性时间解析辅助函数 `toSafeTimestamp(value: unknown): Date | null`，用 `Number()` 转换并 `isNaN` 兜底为 `null`
- [ ] 1.2 将 `c_time: new Date(o.cTime)` 改为 `c_time: toSafeTimestamp(o.cTime)`
- [ ] 1.3 将 `u_time: o.uTime ? new Date(o.uTime) : null` 改为 `u_time: toSafeTimestamp(o.uTime)`

## 2. 测试

- [ ] 2.1 在 `archive-service.test.ts` 新增用例：构造一条 `cTime` 为空串/`uTime` 为 `undefined` 的订单，验证 `syncOrders` 不抛 `RangeError` 且其余字段正常返回
- [ ] 2.2 新增用例：合法毫秒值经解析后等于对应 `Date`

## 3. 验证与部署

- [ ] 3.1 运行 `archive-service.test.ts` 确认通过
- [ ] 3.2 重跑 `sync:orders` 拉取 7/18 数据（验证全量同步不再崩溃，且 `trade_orders` 含 7/18 VIRTUAL 订单）
- [ ] 3.3 重启 trading 服务触发 settler 聚合，验证 `round_trips` 出现 7/18 VIRTUAL RoundTrip
