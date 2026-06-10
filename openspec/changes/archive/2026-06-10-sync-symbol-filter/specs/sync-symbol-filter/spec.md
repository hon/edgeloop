## ADDED Requirements

### Requirement: CLI 支持按标的过滤同步
CLI 工具 SHALL 支持通过 `--symbol` 参数指定要同步的标的名称，可重复传入多个值。

#### Scenario: 通过 --symbol 指定单个标的
- **WHEN** 执行 `node cli.js --exchange OKX --symbol BTC-USDT-SWAP`
- **THEN** 只同步 OKX 数据源中名称为 `BTC-USDT-SWAP` 的标的，不同步其他标的

#### Scenario: 通过 --symbol 指定多个标的
- **WHEN** 执行 `node cli.js --exchange OKX --symbol BTC-USDT-SWAP --symbol ETH-USDT-SWAP`
- **THEN** 只同步 `BTC-USDT-SWAP` 和 `ETH-USDT-SWAP` 两个标的

#### Scenario: 不传 --symbol 时同步全部标的
- **WHEN** 执行 `node cli.js --exchange OKX`
- **THEN** 同步 OKX 数据源的全部标的（与当前行为一致）

#### Scenario: 指定的 --symbol 不存在于该数据源
- **WHEN** 执行 `node cli.js --exchange OKX --symbol NONEXISTENT`
- **THEN** 不报错退出，报告 `symbolCount=0`

### Requirement: CLI 支持全量回填模式
CLI 工具 SHALL 支持通过 `--full` 参数在同步时忽略已有增量状态，从最早时间戳开始全量回拉 K 线数据。

#### Scenario: --full 模式下从 0 开始拉取
- **WHEN** 已同步过 `BTC-USDT-SWAP` 的 1h 数据（lastTimestamp=1700000000000），然后执行 `node cli.js --exchange OKX --symbol BTC-USDT-SWAP --full`
- **THEN** 忽略已保存的 `1700000000000`，从时间戳 `0` 开始拉取

#### Scenario: 不传 --full 时保持增量行为
- **WHEN** 已同步过 `BTC-USDT-SWAP` 的 1h 数据（lastTimestamp=1700000000000），然后执行 `node cli.js --exchange OKX --symbol BTC-USDT-SWAP`
- **THEN** 从 `lastTimestamp+1` 开始增量拉取

### Requirement: SyncManager 编程 API 支持标的过滤和全量回填
`SyncManager.run()` 方法 SHALL 接受 `symbols?: string[]` 和 `full?: boolean` 可选参数，由 `SyncManager.syncExchange()` 和 `syncSymbol()` 逐层传递。

#### Scenario: run() 传入 symbols 过滤标的
- **WHEN** 调用 `manager.run(undefined, undefined, ['SYM1'])`
- **THEN** `fetchKlines` 只被 `SYM1` 调用，不被 `SYM2` 调用

#### Scenario: run() 传入 full=true 重置同步状态
- **WHEN** 调用 `manager.run(undefined, undefined, undefined, true)`
- **THEN** `fetchKlines` 的 `from` 参数为 `0` 而非增量值
