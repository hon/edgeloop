## ADDED Requirements

### Requirement: MootdxAdapter 实现 SyncSource 接口

系统 SHALL 提供 `MootdxAdapter` 类，实现 `SyncSource` 接口，通过 Python 子进程间接调用 mootdx 获取 A 股数据。

`MootdxAdapter` SHALL：
- `exchange = 'MOOTDX'`
- `kind = 'a-stock'`
- `connect()` 方法为空操作（子进程无状态）
- `fetchSymbols()` 通过子进程调用 `mootdx-fetcher.py securities --exchange SH/SZ` 获取证券列表
- `fetchKlines(symbol, interval, from, to)` 通过子进程调用 `mootdx-fetcher.py kline --code <symbol> --period <period>`，返回 `ARawRow[]`（`dataSource='MOOTDX'`）
- `getSymbolName()` 返回 `fetchSymbols` 中缓存的标的名称
- 自动重试连接错误和超时错误（`maxRetries` 配置），指数退避

文件路径：`src/data-storage/sync-engine/src/sources/mootdx/mootdx-adapter.ts`

#### Scenario: MootdxAdapter 拉取日线 K 线

- **WHEN** 调用 `adapter.fetchKlines('600519', '1D', from, to)`
- **THEN** adapter 执行 `python3 mootdx-fetcher.py kline --code 600519 --period 1d --count 5000`
- **AND** 捕获 stdout NDJSON 输出
- **AND** 经 mapper 转换为 `ARawRow[]`
- **AND** `dataSource` 字段设置为 `'MOOTDX'`

#### Scenario: MootdxAdapter 支持 1h 周期

- **WHEN** 调用 `adapter.fetchKlines('000001', '1h', from, to)`
- **THEN** adapter 将 `'1h'` 映射为 mootdx 的分钟周期参数
- **AND** 成功返回 `ARawRow[]`

#### Scenario: MootdxAdapter 获取标的列表

- **WHEN** 调用 `adapter.fetchSymbols()`
- **THEN** adapter 分别执行 `mootdx-fetcher.py securities --exchange SH` 和 `SZ`
- **AND** 应用 `symbolFilter` 过滤（codePrefixes + excludeNamePatterns + 交易所特化）
- **AND** 返回去重后的代码列表
- **AND** 每个标的的名称被缓存到内部 `symbolNames` Map

#### Scenario: Python 子进程异常处理

- **WHEN** mootdx 子进程退出码非零
- **THEN** adapter 抛出 `MootdxProcessError`，包含 exit code 和 stderr 内容
- **WHEN** 子进程超时（默认 60s）
- **THEN** adapter 抛出 `MootdxTimeoutError`
- **WHEN** 连接通达信服务器失败
- **THEN** adapter 识别 stderr 中的连接错误特征，抛出 `MootdxConnectionError`（可重试）
- **WHEN** stdout 无法解析为有效 NDJSON
- **THEN** adapter 抛出 `MootdxDataError`

### Requirement: mootdx-fetcher.py Python CLI 脚本

系统 SHALL 提供一个 Python CLI 脚本 `mootdx-fetcher.py`，封装 mootdx 调用，通过命令行参数控制行为，通过 stdout 输出 NDJSON。

子命令：
- `kline` — 获取 K 线数据。参数：`--code`（证券代码）、`--period`（周期：1m/5m/15m/30m/60m/1d/1w/1M）、`--count`（K 线根数，默认 800）
- `securities` — 获取证券列表。参数：`--exchange`（SH/SZ）

文件路径：`src/data-storage/sync-engine/src/sources/mootdx/mootdx-fetcher.py`

#### Scenario: kline 子命令输出 NDJSON

- **WHEN** 执行 `python3 mootdx-fetcher.py kline --code 600519 --period 1d --count 100`
- **THEN** stdout 每行输出一个 NDJSON 记录：`{"code": "600519", "open": 190.5, "high": 192.0, "low": 189.0, "close": 191.5, "vol": 12345678, "amount": 2.35e9, "datetime": "2026-06-13"}`
- **AND** 退出码为 0

#### Scenario: securities 子命令输出 NDJSON

- **WHEN** 执行 `python3 mootdx-fetcher.py securities --exchange SH`
- **THEN** stdout 每行输出 `{"code": "600519", "name": "贵州茅台", "exchange": "SH"}`
- **AND** 支持自动分页（mootdx stocks 每次返回一定数量，脚本循环拉取）

#### Scenario: 连接失败时错误处理

- **WHEN** 无法连接任何通达信服务器
- **THEN** stderr 输出 "连接失败"
- **AND** 退出码为 1

#### Scenario: 未安装 mootdx 时提示

- **WHEN** `import mootdx` 失败
- **THEN** stderr 输出 "请先安装 mootdx: pip install 'mootdx[all]'"
- **AND** 退出码为 2

### Requirement: MOOTDX 源注册与配置

系统 SHALL 在 `cli.ts` 中通过 `SyncManager.registerSource('MOOTDX', ...)` 注册 MOOTDX 源，并在 `sync.config.json` 中提供 MOOTDX 配置块。

#### Scenario: CLI 注册 MOOTDX 源

- **WHEN** 执行 `cli.ts --exchange MOOTDX --full`
- **THEN** SyncManager 通过注册的 factory 创建 `MootdxAdapter` 实例
- **AND** 传入 `maxRetries: 3` 和 `symbolFilter: aStockFilter`
- **AND** 开始同步 A 股 K 线数据（1D/1h/1W）

#### Scenario: sync.config.json MOOTDX 配置块

- **WHEN** 加载 `sync.config.json`
- **THEN** `exchanges.MOOTDX` 包含：`enabled: true`, `intervals: ["1h", "1D", "1W"]`, `symbols: "all"`, `backfill`, `request`, `autoSync` 配置段
- **AND** 可通过 `enabled: false` 关闭 MOOTDX 源而不影响其他源
