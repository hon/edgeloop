# pytdx 数据源接入与多源数据架构设计

> 最后更新: 2026-06-13 | 状态: 已评审，待进入 `/openspec-propose`

---

## Purpose

定义 pytdx 数据源接入与多源数据架构：通过 PytdxAdapter + Python CLI 从通达信获取 A 股数据，并以两层 schema 统一 TickFlow（现有）与 pytdx 两个数据源的数据写入、映射和查询。

## 1. 背景与问题

### 1.1 TickFlow 的局限性

当前系统 A 股数据仅依赖 TickFlow 数据源，存在两个核心问题：

**问题一：数据同步慢，免费版支持有限**
TickFlow 免费版对数据请求有严格限制，批量同步全量 A 股数据耗时过长，影响数据时效性和完整性。

**问题二：数据源与交易券商不一致**
系统目前仅支持"招商证券"作为交易通道。招商证券使用**通达信行情系统**作为底层数据源，而 TickFlow 是第三方聚合数据平台，其对 A 股数据的处理和呈现与通达信存在偏差。基于 TickFlow 数据开发的策略在招商证券实盘交易时可能出现"失真"——即回测表现与实盘结果不一致。

### 1.2 解决方案：pytdx

**pytdx** 是一个成熟的 Python 库，直接连接**通达信行情服务器**获取 A 股数据：

| 特性 | 说明 |
|------|------|
| 数据源 | 直连通达信行情主站（与招商证券同源） |
| 周期支持 | tick、1m、5m、15m、30m、**60m(1h)**、day、周、月 |
| 数据种类 | 行情 K 线、分时、盘口、财务、行业分类、除权除息（xdxr） |
| 成熟度 | 多年维护，社区广泛使用 |
| 协议 | 通达信私有协议（TCP） |

### 1.3 延伸问题：多源数据字段统一

引入 pytdx 后，系统将同时存在 TickFlow（现有）和 pytdx（新增）两个 A 股数据源。不同服务商对数据字段的命名和定义存在差异，由此引出本次设计中最关键的架构决策——**两层数据架构**：

1. **K 线 OHLCV** 类数据：各家源概念等价，仅是字段名不同，应在 mapper 层标准化为统一 schema
2. **元数据/增强数据**（行业分类、财务指标、概念板块等）：各家源**本质不同**（分类体系、指标维度各有差异），不应强行塞入同一张表

---

## 2. 两层数据架构设计

### 2.1 整体设计

```
┌──────────────────────────────────────────────────────────────────┐
│  Layer 1: Canonical（标准化层）                                  │
│  ──────────────────────                                          │
│  所有 adapter 都必须映射到统一 schema                              │
│  供 Scanner、回测引擎等核心消费者使用                              │
│                                                                  │
│  表: {kline_a, adjust_factor_a, stock_info}                      │
│    └── data_source 列标识数据来源                                 │
└──────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────┐
│  Layer 2: Provider-Native（源原生层）                            │
│  ───────────────────────────                                     │
│  保留各数据源特有的数据结构，不强求统一                           │
│  供数据探索、交叉验证、AI Agent 使用                              │
│                                                                  │
│  表: {pytdx_financial, pytdx_xdxr, pytdx_category,               │
│       eastmoney_concept, eastmoney_financial, ...}               │
│    └── 每个源独立建表，字段保留源原意                             │
└──────────────────────────────────────────────────────────────────┘
```

### 2.2 层级职责

| 维度 | Layer 1: Canonical | Layer 2: Provider-Native |
|------|-------------------|--------------------------|
| **用途** | 策略回测、信号扫描等核心业务 | 数据探索、交叉验证、增强策略因子 |
| **Schema** | 统一、固定、强类型 | 每个源自由定义 |
| **消费者** | Scanner、回测引擎、策略 | AI Agent、数据校验工具、人工查询 |
| **跨源一致性** | 必须能对齐 | 保留源本真 |
| **加新源成本** | 写 mapper 映射到统一格式 | 直接建表写入 |
| **跨源对比** | `WHERE data_source = 'PYTDX'` | DuckDB cross-table JOIN |

### 2.3 两层 schema 定义

`sink/schema.ts` SHALL 同时定义 Layer 1 和 Layer 2 的建表 SQL，按职责分离维护。

#### Layer 1: Canonical schema（现有表扩展）

所有现有 A 股相关表 SHALL 新增 `data_source` 列，用于追溯数据来源。

```sql
CREATE TABLE IF NOT EXISTS kline_a (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    "interval"      VARCHAR         NOT NULL,
    date_closed     DATE            NOT NULL,
    open            DECIMAL(20,4)   NOT NULL,
    high            DECIMAL(20,4)   NOT NULL,
    low             DECIMAL(20,4)   NOT NULL,
    close           DECIMAL(20,4)   NOT NULL,
    volume          BIGINT          NOT NULL,
    amount          DECIMAL(28,4)   DEFAULT 0,
    adjust_flag     VARCHAR         NOT NULL DEFAULT 'none',
    change_ratio    DECIMAL(12,4),
    turnover_rate   DECIMAL(12,4),
    trade_days      BIGINT,
    fetched_at      TIMESTAMP       DEFAULT now(),
    UNIQUE (instrument_id, "interval", date_closed, adjust_flag, data_source)
);

CREATE TABLE IF NOT EXISTS adjust_factor_a (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    date            DATE            NOT NULL,
    adj_factor      DECIMAL(20,8)   NOT NULL,
    UNIQUE (instrument_id, date, data_source)
);

CREATE TABLE IF NOT EXISTS stock_info (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    stock_name      VARCHAR,
    list_date       DATE,
    delist_date     DATE,
    market          VARCHAR,
    industry        VARCHAR,
    status          VARCHAR,
    PRIMARY KEY (instrument_id, data_source)
);
```

##### Schema 迁移说明

由于 DuckDB 不支持 `ALTER TABLE ... ADD COLUMN ... UNIQUE ...` 同时变更约束，新旧 Schema 之间的迁移采用**重建表**策略：

```sql
-- 1. 创建带 data_source 的新表
CREATE TABLE kline_a_new AS SELECT
    instrument_id, 'TICKFLOW' AS data_source, "interval", date_closed,
    open, high, low, close, volume, amount, adjust_flag,
    change_ratio, turnover_rate, trade_days, fetched_at
FROM kline_a;
-- 2. 删除旧表
DROP TABLE kline_a;
-- 3. 重命名新表
ALTER TABLE kline_a_new RENAME TO kline_a;
```

`adjust_factor_a` 和 `stock_info` 同理迁移。已有数据的 `data_source` 统一填充为 `'TICKFLOW'`。

##### `stock_info` 表设计说明

`stock_info` 的 `data_source` 不同于 `kline_a`——它描述的是"这只股票是什么"的元信息，原则上不应跨源重复。当前采用 `PRIMARY KEY (instrument_id, data_source)` 是出于实现一致性考量；如果后续发现各源之间的 `stock_info` 数据高度重复（如代码、名称、上市日期完全相同），可回退到单列主键 + 唯一源更新语义。

> **注意**：`stock_info` 表的主键设计为开放决策——可在实现阶段根据各数据源返回的 stock_info 实际差异程度重新评估。

##### `A_STOCK_COLUMNS` 常量同步更新

`schema.ts` 中的 `A_STOCK_COLUMNS` 常量是 `LocalDataStore` 构造 SQL 的权威字段名数组，新增 `data_source` 列后必须同步更新：

```typescript
// 原定义
export const A_STOCK_COLUMNS = [
  'instrument_id', 'interval', 'date_closed', ...

// 更新后
export const A_STOCK_COLUMNS = [
  'instrument_id', 'data_source', 'interval', 'date_closed', ...
]
```

#### Scenario: data_source 列区分数据来源

- **WHEN** TickFlowAdapter 写入 `kline_a` 表
- **THEN** `data_source` 自动填充为 `'TICKFLOW'`
- **WHEN** PytdxAdapter 写入同一只股票的同一周期
- **THEN** `data_source` 自动填充为 `'PYTDX'`
- **AND** 两行数据在表中共存，互不覆盖
- **AND** 消费者通过 `WHERE data_source = 'PYTDX'` 选择数据源

#### Layer 2: Provider-Native schema（按源新建）

各数据源的独特数据 SHALL 以 `{source}_{category}` 命名规则独立建表，不强求统一 schema。

```sql
-- pytdx 专属
CREATE TABLE IF NOT EXISTS pytdx_financial (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    report_date     DATE            NOT NULL,
    eps             DECIMAL(10,4),   -- 每股收益
    roe             DECIMAL(10,4),   -- 净资产收益率
    profit_yoy      DECIMAL(10,4),   -- 净利润同比
    gross_margin    DECIMAL(10,4),   -- 毛利率
    debt_ratio      DECIMAL(10,4),   -- 资产负债率
    UNIQUE (instrument_id, report_date)
);

CREATE TABLE IF NOT EXISTS pytdx_xdxr (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    ex_date         DATE            NOT NULL,
    category        VARCHAR,           -- 权益类型（配送转派）
    fenghong_before DECIMAL(10,4),   -- 分红送股前
    fenghong_after  DECIMAL(10,4),   -- 分红送股后
    UNIQUE (instrument_id, ex_date, category)
);

CREATE TABLE IF NOT EXISTS pytdx_category (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    category_name   VARCHAR         NOT NULL,  -- 通达信行业分类
    category_type   VARCHAR         NOT NULL DEFAULT 'industry',  -- industry / concept / area
    UNIQUE (instrument_id, category_name, category_type)
);
```

#### Scenario: Provider-Native 表保留源生字段名

- **WHEN** pytdx 财务数据写入 `pytdx_financial` 表
- **THEN** 字段命名使用 pytdx 原义（如 `eps`、`roe`）
- **AND** 不与任何其他源的字段名强求对齐
- **WHEN** 一个源不存在某类数据
- **THEN** 该源对应的 Provider-Native 表不存在（不创建空表）

### 2.4 数据格式映射链

```
                       Layer 1 (Canonical)              Layer 2 (Provider-Native)
                      ┌──────────────────┐             ┌──────────────────────┐
pytdx ── mapper ──►  │  kline_a         │             │  pytdx_financial     │
                      │  adjust_factor_a │             │  pytdx_xdxr          │
TickFlow ── mapper ──►│  stock_info      │             │  pytdx_category      │
                      └──────────────────┘             └──────────────────────┘
                            │
                            ▼
                     LocalDataStore
                     (只读 Layer 1)
```

### 2.5 `ARawRow` 类型扩展

为支持 `data_source` 列的写入链路，`base.ts` 中的 `ARawRow` 接口 SHALL 新增 `dataSource` 字段。

```typescript
// src/data-storage/sync-engine/src/source/base.ts — ARawRow 更新
export interface ARawRow extends RawKlineRow {
  /** 日期（YYYY-MM-DD） */
  dateClosed: string
  /** 成交额（元） */
  amount: number
  /** 复权标记 */
  adjustFlag: string
  /** 涨跌幅 */
  changeRatio: number | null
  /** 换手率 */
  turnoverRate: number | null
  /** 交易天数 */
  tradeDays: number | null
  /** 数据来源标识（新增） */
  dataSource: string
}
```

#### Scenario: 各 mapper 填充 dataSource

- **WHEN** `TickFlowAdapter` 的 mapper 构造 `ARawRow` 时
- **THEN** `dataSource` 字段填充为 `'TICKFLOW'`
- **WHEN** `PytdxAdapter` 的 mapper 构造 `ARawRow` 时
- **THEN** `dataSource` 字段填充为 `'PYTDX'`

> **设计说明**：`dataSource` 在 `ARawRow` 层面定义而非 `RawKlineRow` 基类，因为 Crypto 数据源（OKX）当前不存在多源并存场景，暂不需要 `dataSource` 字段。如果未来 Crypto 侧也需要多源数据（如 Binance、Bybit 等），再将 `dataSource` 上提到 `RawKlineRow` 基类。

---

## 3. PytdxAdapter 设计

### 3.1 架构模式

pytdx 是 Python 库，系统是 TypeScript。采用 **Subprocess Adapter** 模式——Node.js 通过 `execa` 派生子进程执行 Python 脚本，通过 stdout JSON 管道通信。

```
PytdxAdapter (TypeScript)
  │
  │ execa('python3', ['pytdx-fetcher.py', 'kline', ...])
  │
  ▼
pytdx-fetcher.py (Python)
  │
  │ pytdx.TdxHq_API.connect() → get_security_bars()
  │
  ▼
stdout JSON → PytdxAdapter.parseJSON() → ARawRow[]
```

### 3.2 PytdxAdapter 实现 SyncSource 接口

系统 SHALL 提供 `PytdxAdapter` 类，实现 `SyncSource` 接口，通过 Python 子进程间接调用 pytdx 获取 A 股数据。

```
文件路径: src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts
```

#### Scenario: PytdxAdapter 拉取 K 线

- **WHEN** 调用 `adapter.fetchKlines('600519', '1d', from, to)`
- **THEN** adapter 执行 `python3 pytdx-fetcher.py kline --code 600519 --period 1d --from <from> --to <to>`
- **AND** 捕获 stdout JSON 输出
- **AND** 经 mapper 转换为 `ARawRow[]`
- **AND** `data_source` 字段设置为 `'PYTDX'`

#### Scenario: PytdxAdapter 支持 1h 周期

- **WHEN** 调用 `adapter.fetchKlines('600519', '1h', from, to)`
- **THEN** adapter 将 `'1h'` 映射为 pytdx 的 `'60min'` 周期参数
- **AND** 成功返回 `ARawRow[]`（TickFlow 和 rustdx 均不支持此周期）

#### Scenario: PytdxAdapter 获取标的列表

- **WHEN** 调用 `adapter.fetchSymbols()`
- **THEN** adapter 执行 `python3 pytdx-fetcher.py securities --exchange SH` 和 `SZ`
- **AND** 返回全量 A 股代码列表
- **AND** 包含股票名称、上市日期、市场板块等信息

#### Scenario: Python 子进程异常处理

- **WHEN** Python 子进程退出码非零
- **THEN** adapter 抛出 `PytdxProcessError`，包含 exit code 和 stderr 内容
- **WHEN** Python 子进程运行超时（默认 60s，可配置）
- **THEN** adapter 通过 `execa` 的 `timeout` 选项终止进程，抛出 `PytdxTimeoutError`
- **WHEN** stdout 无法解析为有效 NDJSON
- **THEN** adapter 抛出 `PytdxDataError`，包含原始输出的前 500 字符
- **WHEN** 连接通达信服务器失败（TCP 超时、连接重置等）
- **THEN** adapter 根据 stderr 中的错误特征识别连接类错误，抛出 `PytdxConnectionError`

**错误类型层级**（定义在 `sources/pytdx/types.ts`）：

```typescript
/** pytdx 数据获取统一错误基类 */
export class PytdxFetchError extends Error {
  constructor(message: string) { super(message); this.name = 'PytdxFetchError' }
}

/** 连接通达信服务器失败 — 可重试 */
export class PytdxConnectionError extends PytdxFetchError {
  constructor(message: string) { super(message); this.name = 'PytdxConnectionError' }
}

/** 子进程超时 — 可重试 */
export class PytdxTimeoutError extends PytdxFetchError {
  constructor(message: string) { super(message); this.name = 'PytdxTimeoutError' }
}

/** 返回数据格式异常 — 不可重试（数据问题，重试不会改变） */
export class PytdxDataError extends PytdxFetchError {
  constructor(message: string) { super(message); this.name = 'PytdxDataError' }
}

/** 子进程非零退出 — 需视 stderr 内容判断是否可重试 */
export class PytdxProcessError extends PytdxFetchError {
  readonly exitCode: number
  readonly stderr: string
  constructor(message: string, exitCode: number, stderr: string) {
    super(message)
    this.name = 'PytdxProcessError'
    this.exitCode = exitCode
    this.stderr = stderr
  }
}
```

> **设计依据**：遵循项目经验 [Callback → Promise 桥接时错误状态码信息丢失](../../../knowledge/lessons/lesson-007-callback-to-promise-status-loss.md) 的原则——回调/子进程通信边界应传递结构化错误对象，以便上游重试逻辑判断是否可恢复。

PytdxAdapter 在 `fetchKlines()` 内部应对 `PytdxConnectionError` 和 `PytdxTimeoutError` 执行自动重试（参照 `sync-engine-resilience.md` 的 `withRetry` 模式），重试次数通过 `sync.config.json` 的 `request.maxRetries` 配置。

### 3.3 pytdx-fetcher.py Python CLI 脚本

系统 SHALL 提供一个独立 Python CLI 脚本，封装 pytdx 调用，通过命令行参数控制行为，通过 stdout 输出 JSON。

```
文件路径: src/data-storage/sync-engine/src/sources/pytdx/fetcher.py
```

（与 `okx/`、`tickflow/` 源将同类文件放在同一目录的模式一致）

#### 子命令设计

| 子命令 | 功能 | 关键参数 |
|--------|------|---------|
| `kline` | 获取 K 线数据 | `--code`, `--period`, `--from`, `--to`, `--count` |
| `securities` | 获取证券列表 | `--exchange` (SH/SZ) |
| `financial` | 获取财务数据 | `--code`, `--report-date` |
| `xdxr` | 获取除权除息 | `--code` |
| `category` | 获取行业分类 | `--code` 或 `--type` |

#### 协议与约定

- **输入**: 命令行参数（`argparse`），不读环境变量
- **输出**: stdout 输出 **NDJSON（Newline Delimited JSON）**：每行一个 JSON 记录。选用 NDJSON 而非 JSON 数组，因为大数据量下可流式解析，避免一次性加载全部数据到内存
- **错误**: stderr 输出错误信息，非零退出码
- **通信协议**: 一次执行一个请求，无状态，不维持长连接

#### Python 环境依赖

| 依赖 | 用途 | 安装方式 |
|------|------|---------|
| Python ≥ 3.9 | 运行环境 | 用户自行安装 |
| `pytdx` | 通达信行情协议库 | `pip install pytdx` |
| `pandas` | pytdx 内部依赖 | 随 pytdx 自动安装 |

Python 依赖声明在项目根目录的 `requirements.txt` 中（或 `pyproject.toml` [optional-dependencies]），CI/CD 环境通过 `pip install -r requirements.txt` 安装。

#### Scenario: Python 脚本输出格式约定

- **WHEN** 执行 `python3 fetcher.py kline --code 600519 --period 1d`
- **THEN** stdout 每行输出一个 NDJSON 记录
- **AND** 每行为 `{"code": "600519", "open": 190.5, "high": 192.0, "low": 189.0, "close": 191.5, "vol": 12345678, "amount": 2.35e9, "datetime": "2026-06-13"}`
- **AND** stderr 为空
- **WHEN** 连接失败 `python3 fetcher.py kline --code BADCODE --period 1d`
- **THEN** 退出码为 1
- **AND** stderr 包含可读的错误消息

### 3.4 mapper 从 pytdx 格式映射到 Canonical 层

系统 SHALL 提供 mapper 函数，将 pytdx JSON 输出转换为 `ARawRow`（Canonical 层格式）。

```
文件路径: src/data-storage/sync-engine/src/sources/pytdx/mappers.ts
```

#### 字段映射表

| ARawRow 字段 | pytdx 来源 | 转换逻辑 |
|-------------|-----------|---------|
| `instrumentId` | `code` | 直接使用，如 `'600519'` |
| `timestampStart` | `datetime` | 日线：`Date.parse('2026-06-13')` → Unix 毫秒<br>分钟线：`Date.parse('2026-06-13 10:30')` → Unix 毫秒 |
| `interval` | 传入参数 | 透传 |
| `dateClosed` | `datetime` | pytdx 日线返回 `YYYY-MM-DD`，分钟线返回 `YYYY-MM-DD HH:mm`，截取前 10 个字符作为日期 |
| `open` | `open` | 直接使用 |
| `high` | `high` | 直接使用 |
| `low` | `low` | 直接使用 |
| `close` | `close` | 直接使用 |
| `volume` | `vol` | 名称标准化（`vol` → `volume`），单位：手 |
| `amount` | `amount` | 直接使用，单位：元 |
| `adjustFlag` | 无（原始数据） | 默认 `'none'`，复权数据在 xdxr 路径处理 |
| `changeRatio` | `price_change` / `prev_close` | 可选计算：`(close - prev_close) / prev_close` |
| `turnoverRate` | 无 | 需要结合流通股本计算，初始为 `null` |
| `tradeDays` | 无 | 暂无来源，初始为 `null` |
| `dataSource` | 固定值 | 始终填充 `'PYTDX'` |

#### Scenario: mapper 正确处理多周期

- **WHEN** pytdx 返回日线数据（`datetime` 为 `2026-06-13`）
- **THEN** `dateClosed` 为 `'2026-06-13'`
- **WHEN** pytdx 返回 60min 数据（`datetime` 为 `2026-06-13 10:30`）
- **THEN** `dateClosed` 为 `'2026-06-13'`（截取日期部分）
- **AND** `timestampStart`（直接计算）为对应 Unix 毫秒时间戳

### 3.5 项目文件结构

```
src/data-storage/sync-engine/src/
├── sources/
│   ├── pytdx/
│   │   ├── pytdx-adapter.ts    ← PytdxAdapter 实现 SyncSource
│   │   ├── mappers.ts          ← pytdx → ARawRow 映射
│   │   ├── fetcher.py          ← Python CLI 封装 pytdx
│   │   └── types.ts            ← pytdx 数据类型定义（TS 侧）
│   ├── okx/                    ← 现有
│   └── tickflow/               ← 现有
├── sink/
│   └── schema.ts               ← 更新：新增 Layer 2 schema
```

---

## 4. LocalDataStore 变更

### 4.1 QueryOptions 支持按 dataSource 过滤

`LocalDataStore` SHALL 扩展 `QueryOptions`，支持可选的 `dataSource` 过滤参数。

```typescript
// src/market-interface/data/src/local-store.ts — QueryOptions 更新
export interface QueryOptions {
  /** 完整交易对字符串，如 `'PYTDX:600519'` 或 `'TICKFLOW:600519'` */
  symbol: string
  /** K 线周期 */
  interval: Interval
  /** 起始时间戳（Unix ms，包含） */
  from: number
  /** 结束时间戳（Unix ms，不包含） */
  to: number
  /** 可选：按数据源过滤（新增）。不传则返回所有源的数据 */
  dataSource?: string
}
```

#### Scenario: query 不传 dataSource 保持向后兼容

- **WHEN** 调用 `store.query({ symbol: 'TICKFLOW:600519', interval: '1d', from, to })`
- **THEN** 行为不变，返回该 symbol 的所有数据（不按数据源过滤）
- **AND** 对于有多源数据的标的，返回多行（调用方自行处理重复）

#### Scenario: query 传入 dataSource 过滤

- **WHEN** 调用 `store.query({ symbol: 'TICKFLOW:600519', interval: '1d', from, to, dataSource: 'PYTDX' })`
- **THEN** 仅返回 `data_source = 'PYTDX'` 的行

### 4.2 `query()` 路由逻辑扩展

当前 `query()` 通过 `parseSymbol` 提取交易所前缀，硬编码 `if (exchange === 'TICKFLOW')` 路由到 `queryAKline`。引入 pytdx 后，`PYTDX` 前缀也应路由到 A 股查询路径。

**方案**：将硬编码判断改为基于"交易所标识 → 市场类型"的映射表：

```typescript
// src/market-interface/data/src/local-store.ts — query() 路由更新
private static A_STOCK_EXCHANGES = new Set(['TICKFLOW', 'PYTDX'])

async query(options: QueryOptions): Promise<MarketDataEvent[]> {
  this.ensureOpen()
  const { exchange, pureSymbol } = this.parseSymbol(options.symbol)

  if (LocalDataStore.A_STOCK_EXCHANGES.has(exchange)) {
    return this.queryAKline(exchange, pureSymbol, options.interval, options.from, options.to, options.dataSource)
  }
  return this.queryCrypto(exchange || 'OKX', pureSymbol, options.interval, options.from, options.to)
}
```

### 4.3 `queryAKline` SQL 支持 dataSource 过滤

`queryAKline` 方法 SHALL 在 SQL 的 WHERE 子句中增加可选的 `data_source` 过滤：

```typescript
private async queryAKline(
  exchange: string,
  symbol: string,
  intervalVal: Interval,
  from: number,
  to: number,
  dataSource?: string,  // 新增参数
): Promise<MarketDataEvent[]> {
  const fromDate = new Date(from).toISOString().slice(0, 10)
  const toDate = new Date(to).toISOString().slice(0, 10)

  let sql = `SELECT date_closed, "interval", open, high, low, close, volume
     FROM kline_a
     WHERE instrument_id = $1 AND "interval" = $2
       AND date_closed >= $3 AND date_closed < $4`
  const params: unknown[] = [symbol, intervalVal, fromDate, toDate]

  if (dataSource) {
    sql += ` AND data_source = $${params.length + 1}`
    params.push(dataSource)
  }

  sql += ` ORDER BY date_closed`
  const rows = await this.runQuery<AStockRow>(sql, ...params)
  // ... 映射逻辑不变
}
```

### 4.4 `getAvailableSymbols` 支持按 dataSource 过滤

`getAvailableSymbols` 的 A 股路径当前只查 `SELECT DISTINCT instrument_id FROM kline_a`。多源共存后同一个股票代码可能出现多次，应扩展 `filter.source` 参数支持 `data_source` 过滤：

```typescript
// getAvailableSymbols 的 A 股查询更新
if (!filter?.kind || filter.kind === 'a-stock') {
  let sql = `SELECT DISTINCT instrument_id FROM kline_a`
  const params: string[] = []
  if (filter?.source) {
    sql += ` WHERE data_source = $1`
    params.push(filter.source)
  }
  const aStock = await this.runQuery<{ instrument_id: string }>(sql, ...params)
  for (const r of aStock) {
    results.push({ exchange: filter?.source || 'TICKFLOW', base: r.instrument_id })
  }
}
```

---

## 5. 实施计划

### Phase 1: Schema 先行（最小改动，高价值）

**目标**：先把 `data_source` 列加进去，为多源共存打好基础。

| 步骤 | 文件 | 改动 |
|------|------|------|
| 1.1 | `sink/schema.ts` | `kline_a`、`adjust_factor_a`、`stock_info` 加 `data_source` 列 + UNIQUE 约束更新 |
| 1.2 | `sink/schema.ts` | `A_STOCK_COLUMNS` 常量追加 `'data_source'` |
| 1.3 | `sink/schema.ts` | 新增 Layer 2 的 `pytdx_financial`、`pytdx_xdxr`、`pytdx_category` 表定义 |
| 1.4 | `source/base.ts` | `ARawRow` 接口新增 `dataSource: string` 字段 |
| 1.5 | `sink/db-writer.ts` | `insertAStock()` 的 SQL 加 `data_source` 列，`AKlineRow` 类型加 `dataSource` 字段 |
| 1.6 | `sources/tickflow/mappers.ts` | mapper 写入时填充 `dataSource: 'TICKFLOW'` |
| 1.7 | DB migration 脚本 | 重建 `kline_a`、`adjust_factor_a`、`stock_info` 三表，已有行填充 `'TICKFLOW'` |
| 1.8 | `market-interface/data/src/local-store.ts` | `QueryOptions` 新增可选 `dataSource`，`query()` 路由逻辑扩展（见 §4.2），`queryAKline` SQL 增加 dataSource 过滤（见 §4.3） |

**产出**：数据结构就绪，数据源之间可共存和追溯。

### Phase 2: pytdx adapter 核心链路（最小可用）

**目标**：实现 pytdx 的 K 线获取能力，与 TickFlow 并行运行。

| 步骤 | 文件 | 改动 |
|------|------|------|
| 2.1 | `sources/pytdx/fetcher.py` | Python CLI 脚本，实现 `kline` 和 `securities` 子命令，NDJSON 输出 |
| 2.2 | `sources/pytdx/pytdx-adapter.ts` | PytdxAdapter 类，实现 `fetchKlines()` 和 `fetchSymbols()`，包含结构化错误处理 |
| 2.3 | `sources/pytdx/mappers.ts` | pytdx → ARawRow 映射函数（含 NDJSON 解析） |
| 2.4 | `sources/pytdx/types.ts` | TypeScript 类型定义 + 错误类型层级（`PytdxFetchError` 系列） |
| 2.5 | `cli.ts` | 注册 `PYTDX` 源到 SyncManager |
| 2.6 | `sync.config.json` | 新增 PYTDX 配置块（见下方配置示例） |

**配置示例**（`data/market-data-sync/sync.config.json` 的 PYTDX 段）：

```json
{
  "exchanges": {
    "PYTDX": {
      "enabled": true,
      "intervals": ["1d", "1h"],
      "symbols": "all",
      "symbolFilter": {
        "codePrefixes": ["3", "6", "0"],
        "excludeNamePatterns": ["ST"]
      },
      "backfill": {
        "batchSize": 50,
        "maxConcurrent": 3,
        "countPerBatch": 10000
      },
      "request": {
        "maxRetries": 3,
        "baseDelayMs": 2000,
        "maxDelayMs": 30000
      },
      "autoSync": {
        "enabled": true,
        "marketType": "a-stock",
        "timezone": "Asia/Shanghai",
        "closeHour": 15,
        "closeMinute": 0
      }
    }
  }
}
```

> `request.maxRetries` 决定 Python 子进程调用失败后的自动重试次数（对齐 [`sync-engine-resilience.md`](../global/sync-engine-resilience.md) 的配置字段命名）。

**产出**：`pnpm sync --exchange PYTDX` 可同步 K 线数据。

### Phase 3: pytdx 功能补全

**目标**：覆盖 pytdx 的全部有价值能力。

| 步骤 | 内容 |
|------|------|
| 3.1 | 支持 `fetchKlinesBatch()` 批量拉取（Python 端多线程并发） |
| 3.2 | 支持财务数据 → `pytdx_financial` 表 |
| 3.3 | 支持除权除息数据 → `pytdx_xdxr` 表 |
| 3.4 | **除权息 → 复权因子映射**（独立子设计任务）：从 `pytdx_xdxr` 的"分红送股配股"事件推导 `adjust_factor_a` 表中的复权因子。`adjust_factor_a` 是 Canonical 层表，消费者（回测/策略）直接依赖其 `adj_factor` 值。映射逻辑需在实现时独立设计 |
| 3.5 | 支持行业分类 → `pytdx_category` 表 |
| 3.6 | 通达信主站 failover：Python 脚本内置多个主站 IP，连接失败时自动轮换。主站 IP 列表维护在 `fetcher.py` 中（硬编码 + 定期更新的注释说明） |

**产出**：pytdx 数据源能力完备。

### Phase 4: 生产加固

**目标**：达到与 TickFlow 同等级的生产可用性。**Phase 4 的具体方案取决于 Phase 2 的实测性能数据。**

| 步骤 | 内容 | 触发条件 |
|------|------|---------|
| 4.1 | 子进程重试集成：PytdxAdapter 内部对 `PytdxConnectionError` / `PytdxTimeoutError` 执行自动重试，对齐 `sync-engine-resilience.md` 的 `withRetry` 模式 | 始终执行 |
| 4.2 | Python 子进程连接池（常驻进程模式）：**仅在 Phase 2 验证 one-shot `execa` 模式性能不足时启用**。若 one-shot 模式下 5000 只日线全量同步耗时 > 30 分钟，再评估连接池方案。常驻进程需要额外实现心跳保活、自动重连，复杂度显著增加 | 条件性执行 |
| 4.3 | Python 进程健康检查与自动重启（连接池模式的配套方案） | 随 4.2 条件执行 |
| 4.4 | 性能对比测试（pytdx vs TickFlow 同步速度） | 始终执行 |
| 4.5 | 数据一致性校验脚本（跨源对比 OHLCV 差异） | 始终执行 |

---

## 6. 影响范围

### 新增文件

| 文件 | 层 | 说明 |
|------|----|------|
| `sync-engine/src/sources/pytdx/pytdx-adapter.ts` | 新增 | PytdxAdapter 实现 SyncSource |
| `sync-engine/src/sources/pytdx/mappers.ts` | 新增 | pytdx → ARawRow 映射 |
| `sync-engine/src/sources/pytdx/fetcher.py` | 新增 | Python CLI 封装 pytdx |
| `sync-engine/src/sources/pytdx/types.ts` | 新增 | pytdx 数据类型定义 |

### 修改文件

| 文件 | 改动 | 说明 |
|------|------|------|
| `sync-engine/src/sink/schema.ts` | Layer 1 加 data_source 列 + UNIQUE 约束更新 + Layer 2 建表 SQL + `A_STOCK_COLUMNS` 更新 | schema 集中管理 |
| `sync-engine/src/source/base.ts` | `ARawRow` 补充 `dataSource: string` 字段 | 类型扩展 |
| `sync-engine/src/sink/db-writer.ts` | `insertAStock()` SQL 加 `data_source` 列，`AKlineRow` 加 `dataSource` | 写入时填充 data_source |
| `sync-engine/src/sources/tickflow/mappers.ts` | 补充 `dataSource: 'TICKFLOW'` | mapper 更新 |
| `sync-engine/src/sources/tickflow/tickflow-adapter.ts` | 无接口变更，仅 mapper 透传 dataSource | 透明修改 |
| `sync-engine/src/cli.ts` | 注册 PYTDX 源 | 编排层扩展 |
| `market-interface/data/src/local-store.ts` | `QueryOptions` + 可选 `dataSource` | 查询接口扩展 |
| `market-interface/data/src/local-store.ts` | `query()` 路由逻辑：硬编码 `TICKFLOW` → `A_STOCK_EXCHANGES` 集合 | 支持 PYTDX 前缀路由 |
| `market-interface/data/src/local-store.ts` | `queryAKline()` SQL 增加可选 `data_source` 过滤 | 按源查询 |
| `market-interface/data/src/local-store.ts` | `getAvailableSymbols()` A 股路径支持 `filter.source` 的 `data_source` 过滤 | 按源列示标的 |

### 消费者影响

| 消费者 | 影响 |
|--------|------|
| Scanner / 策略回测 | **无影响**——默认不传 `dataSource` 保持向后兼容 |
| AI Agent / 数据校验 | **新增能力**——可通过 `dataSource` 参数选择数据源 |
| `adjust_factor_a` 表消费者 | **无影响**——新增列有默认值 |

---

## 7. 与已有架构文档的关系

本设计涉及以下文档的后续更新：

| 文档 | 更新内容 |
|------|---------|
| `architecture-overview.md` | 补充 Python 子进程模式的说明；更新 `data-storage/sync-engine` 目录结构 |
| `data-pipeline-restructure.md` | 补充多源数据路径描述；更新 sync-engine 架构图 |
| `sync-engine-resilience.md` | PytdxAdapter 的子进程重试策略对齐 `withRetry` 范式；PYTDX 配置块增加 `request` 字段 |
| `shared--core-types/` | 如需 `DataSource` 联合类型可扩展 |

## Requirements

### Requirement: 两层数据 schema

`sink/schema.ts` SHALL 同时定义 Layer 1 Canonical schema 与 Layer 2 Provider-Native schema。所有现有 A 股相关表 SHALL 新增 `data_source` 列用于追溯数据来源，`A_STOCK_COLUMNS` 常量 SHALL 同步更新；各数据源的独特数据 SHALL 以 `{source}_{category}` 命名独立建表。`ARawRow` 接口 SHALL 新增 `dataSource` 字段。

#### Scenario: 写入多源 A 股 K 线
- **WHEN** TICKFLOW 和 PYTDX 分别写入同一标的同一周期的 K 线
- **THEN** 数据行通过 `data_source` 区分来源，唯一约束允许两源数据共存

#### Scenario: 查询时按数据源过滤
- **WHEN** 调用 `store.query({ ..., dataSource: 'PYTDX' })`
- **THEN** 仅返回 `data_source = 'PYTDX'` 的行

### Requirement: PytdxAdapter 数据拉取

系统 SHALL 提供实现 `SyncSource` 接口的 `PytdxAdapter`，通过 Python 子进程调用 `pytdx-fetcher.py` 获取数据，并将输出经 mapper 转换为 `ARawRow[]`（`data_source = 'PYTDX'`）。`1h` 周期 SHALL 映射为 pytdx 的 `60min`。子进程非零退出、超时（默认 60s）、非法 NDJSON 和连接失败 SHALL 分别抛出 `PytdxProcessError`、`PytdxTimeoutError`、`PytdxDataError`、`PytdxConnectionError`。

#### Scenario: 拉取 1h K 线
- **WHEN** 调用 `adapter.fetchKlines('600519', '1h', from, to)`
- **THEN** adapter 以 `--period 60min` 执行 Python 脚本并返回 `ARawRow[]`

#### Scenario: 子进程失败
- **WHEN** Python 子进程退出码非零
- **THEN** adapter 抛出包含 exit code 和 stderr 的 `PytdxProcessError`

### Requirement: 多源查询路由

`LocalDataStore` SHALL 扩展 `QueryOptions` 支持可选 `dataSource` 过滤参数，不传时保持向后兼容返回所有源数据。`query()` SHALL 通过交易所映射表将 `TICKFLOW` 和 `PYTDX` 前缀路由到 A 股查询路径，`queryAKline`、`getAvailableSymbols` SHALL 支持按 `dataSource` 过滤。

#### Scenario: 不传 dataSource 保持向后兼容
- **WHEN** 调用 `store.query({ symbol: 'TICKFLOW:600519', interval: '1d', from, to })`
- **THEN** 返回该 symbol 的所有数据，不按数据源过滤

#### Scenario: PYTDX 前缀路由
- **WHEN** 调用 `store.query({ symbol: 'PYTDX:600519', interval: '1d', from, to })`
- **THEN** 请求路由到 `queryAKline` 并返回 A 股 K 线数据
