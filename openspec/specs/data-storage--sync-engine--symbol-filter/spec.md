

## Purpose

CLI 全量回填模式的标的过滤行为。

## Requirements

### Requirement: CLI 支持全量回填模式

CLI 工具 SHALL 支持通过 `--full` 参数在同步时忽略已有增量状态，从最早时间戳开始全量回拉 K 线数据。
**（修改前）**：`--full` 仅拉取一页数据（最多 300 根）。
**（修改后）**：`--full` 触发分页循环，自动拉取全部历史数据直到 API 返回空。

#### Scenario: --full 模式下分页拉取所有历史数据

- **WHEN** 已同步过 `BTC-USDT-SWAP` 的 1d 数据（lastTimestamp=1781020800000，共 100 行），然后执行 `node cli.js --exchange OKX --symbol BTC-USDT-SWAP --full`
- **THEN** 忽略已保存的 `1781020800000`，从时间戳 `0` 开始全部分页拉取，插入行数显著大于已有的 100 行（如 2000+ 行）

#### Scenario: 不传 --full 时保持增量行为

- **WHEN** 已同步过 `BTC-USDT-SWAP` 的 1h 数据（lastTimestamp=1700000000000），然后执行 `node cli.js --exchange OKX --symbol BTC-USDT-SWAP`
- **THEN** 从 `lastTimestamp+1` 开始增量拉取（不触发分页，因为增量区间通常仅少量新数据）
