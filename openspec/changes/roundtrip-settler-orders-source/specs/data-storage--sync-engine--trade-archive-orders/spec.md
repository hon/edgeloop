## MODIFIED Requirements

### Requirement: syncOrders 遍历全 instType
`ArchiveService.syncOrders(client)` SHALL 对 OKX 全部交易品类 `['SWAP','SPOT','FUTURES','MARGIN','OPTION']` 分别调用 `getOrdersHistory` 并合并写入 `trade_orders`，不得仅查默认 `SWAP`，避免非 Swap 订单静默丢失。该接口无 OKX `/trade/fills` 式的 2~3 天窗口限制，可拉取更长时间范围的历史订单。

#### Scenario: 多品类订单均入库
- **WHEN** 账户存在 SWAP 与 SPOT 历史订单
- **THEN** 两者均写入 `trade_orders`，无品类被遗漏

#### Scenario: 长窗口历史可拉取
- **WHEN** `begin = now - 30天`
- **THEN** `getOrdersHistory` 返回该窗口内全部订单（实测可达全月），不受 2~3 天硬窗口限制
