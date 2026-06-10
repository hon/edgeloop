# 本地市场数据同步系统设计

## 背景

目前 Scanner 每次扫描都实时请求 OKX / TickFlow 的 API 获取 K 线数据，在网络层面存在以下问题：

- Node.js 原生 fetch 不支持 `https_proxy` 环境变量，需手动实现 CONNECT 隧道
- HTTP CONNECT 隧道未复用连接，触发 `ECONNRESET`
- TLS 握手失败等瞬态网络错误频繁
- API 限流（429）导致扫描中断

核心思路：将数据同步到本地 DuckDB 数据库，Scanner 改为读取本地数据，从根本上消除网络依赖。

## 架构概览

```
┌──────────────────────┐     ┌──────────────────────────┐
│  定时任务 (cron)       │     │  Scanner (apps/scanner)  │
│  触发同步脚本          │     │    │ .fetchHistorical()  │
└─────────┬────────────┘     └────┬─────────────────────┘
          │                       │
          ▼                       ▼
┌──────────────────────┐     ┌──────────────────────────┐
│  market-data-sync    │     │  market-data-local        │
│  (packages/)         │     │  (packages/)              │
│                      │     │  LocalDataSourcePlugin    │
│  ┌─────────────────┐ │     │  (实现 DataSourcePlugin)  │
│  │ SyncManager     │ │     └──────────┬───────────────┘
│  │ 编排同步流程    │ │                │
│  └────────┬────────┘ │                │
│           │          │                │
│  ┌────────▼────────┐ │                │
│  │ Source Adapters │ │                │
│  │ ┌──────────────┐│ │                │
│  │ │ OkxSource    ││ │                │
│  │ │ TickFlowSrc  ││ │                │
│  │ └──────────────┘│ │                │
│  └────────┬────────┘ │                │
│           │          │                │
│  ┌────────▼────────┐ │                │
│  │ DuckDB Writer   │ │                │
│  │ (批写入)         │ │                │
│  └────────┬────────┘ │                │
└───────────┼──────────┘                │
            │                           │
            ▼                           ▼
    ┌──────────────────────────────────────┐
    │          DuckDB (data/market-data-sync/kline.db)  │
    │                                       │
    │  ┌──────────────┐  ┌──────────────┐  │
    │  │ kline_crypto  │  │ kline_a      │  │
    │  │ (OKX/币安..)  │  │ (A股)        │  │
    │  └──────────────┘  └──────────────┘  │
    │  ┌──────────────┐  ┌──────────────┐  │
    │  │ adjust_factor │  │ stock_info   │  │
    │  └──────────────┘  └──────────────┘  │
    └──────────────────────────────────────┘
```

## 设计决策

### 存储引擎：DuckDB

| 决策 | 理由 |
|------|------|
| 列式存储 | OHLCV 数据天然适合列存，压缩比高，分析查询快 |
| 嵌入式 | 无需部署数据库服务，零运维 |
| 向量化执行 | 回测/扫描时大量分析查询，性能优于 SQLite |
| 分区支持 | 按 (exchange, interval) 分区，查询时自动裁剪 |
| 数据量适配 | 支持千万到亿级行数，SQLite 在行数过大时性能下降明显 |

### 同步策略：多周期独立同步（非聚合）

不采用"存低周期 → 聚合高周期"方案，而是每个周期独立从 API 拉取。核心原因：

1. **数据一致性是最高优先级** — 聚合数据与平台原生数据可能存在细微偏差（分笔归属边界、资金费率结算、Candle reconciliation），对回测和信号生成产生不可接受的误差
2. **存储体积可接受** — DuckDB 列存压缩下，多周期冗余存储的成本极低
3. **历史回填为一次性工作** — 后续只需增量同步，API 调用量可控
4. **限流风险可控** — 定时分批同步，且不同周期分时段拉取，避免瞬时峰值

### 增量同步（而非全量覆盖）

通过 `sync.state` 文件追踪每个 (exchange, symbol, interval) 的最后同步时间戳，每次只拉取增量数据，写入使用 `UNIQUE` 约束 + `INSERT OR REPLACE` 保证幂等。

## 数据模型

### kline_crypto — 数字货币 K 线

```sql
CREATE TABLE kline_crypto (
    exchange         VARCHAR     NOT NULL,  -- 'OKX' | 'BINANCE' ...
    symbol           VARCHAR     NOT NULL,  -- 纯交易对 ID，如 'BTC-USDT-SWAP'
    "interval"       VARCHAR     NOT NULL,  -- '3m' | '15m' | '1h' | '4h' | '1d'
    timestamp_start  BIGINT      NOT NULL,  -- Unix ms，K 线开始时间
    open             DOUBLE      NOT NULL,
    high             DOUBLE      NOT NULL,
    low              DOUBLE      NOT NULL,
    close            DOUBLE      NOT NULL,
    volume           DOUBLE      NOT NULL,  -- 基础货币成交量
    quote_volume     DOUBLE      DEFAULT 0, -- 报价货币成交额
    trades_count     BIGINT      DEFAULT 0, -- 成交笔数
    taker_buy_volume DOUBLE      DEFAULT 0, -- 主动买入基础货币量
    taker_buy_quote  DOUBLE      DEFAULT 0, -- 主动买入报价货币额
    open_interest    DOUBLE      DEFAULT 0, -- 持仓量（仅合约）
    is_complete      BOOLEAN     DEFAULT TRUE,  -- K 线是否已闭合
    fetched_at       TIMESTAMP   DEFAULT now(), -- 本地入库时间

    UNIQUE (exchange, symbol, "interval", timestamp_start)
);

ALTER TABLE kline_crypto SET PARTITION BY (exchange, "interval");
ALTER TABLE kline_crypto SET ORDER BY (symbol, timestamp_start);
```

### kline_a — A 股 K 线

```sql
CREATE TABLE kline_a (
    instrument_id   VARCHAR     NOT NULL,  -- '000001.SZ'
    "interval"      VARCHAR     NOT NULL,  -- '1d' | '1w' | '1m' | '1q' | '1y'
    date_closed     DATE        NOT NULL,  -- 交易日期（K 线结束日）
    open            DECIMAL(20,4) NOT NULL,
    high            DECIMAL(20,4) NOT NULL,
    low             DECIMAL(20,4) NOT NULL,
    close           DECIMAL(20,4) NOT NULL,
    volume          BIGINT      NOT NULL,  -- 成交量（股）
    amount          DECIMAL(28,4) DEFAULT 0,  -- 成交额（元）
    adjust_flag     VARCHAR     NOT NULL DEFAULT 'none',  -- 'none' | 'qfq' | 'hfq'
    change_ratio    DECIMAL(12,4),         -- 涨跌幅（%），API 原始值
    turnover_rate   DECIMAL(12,4),         -- 换手率（%），API 原始值
    trade_days      BIGINT,                -- 年内交易天数，可空
    fetched_at      TIMESTAMP   DEFAULT now(),

    UNIQUE (instrument_id, "interval", date_closed, adjust_flag)
);

ALTER TABLE kline_a SET PARTITION BY ("interval");
ALTER TABLE kline_a SET ORDER BY (instrument_id, date_closed);
```

### adjust_factor_a — A 股复权因子

```sql
CREATE TABLE adjust_factor_a (
    instrument_id   VARCHAR        NOT NULL,
    date            DATE           NOT NULL,   -- 因子生效日期（除权除息日）
    adj_factor      DECIMAL(20,8)  NOT NULL,   -- 后复权因子
    UNIQUE (instrument_id, date)
);
```

### stock_info — A 股股票基础信息

```sql
CREATE TABLE stock_info (
    instrument_id   VARCHAR PRIMARY KEY,
    stock_name      VARCHAR,
    list_date       DATE,
    delist_date     DATE,       -- NULL 表示未退市
    market          VARCHAR,    -- 'SH' | 'SZ' | 'BJ'
    industry        VARCHAR,
    status          VARCHAR     -- '正常' | 'ST' | '*ST' | '停牌'
);
```

## 同步状态管理

文件 `data/market-data-sync/sync.state`（JSON）：

```typescript
interface SyncState {
  version: 1
  last_updated: string           // ISO 8601
  sessions: {
    [exchange: string]: {
      [symbol: string]: {
        [interval: string]: {
          last_timestamp: number   // 已同步到的最大 timestamp_start
          last_fetched: string     // 最近一次拉取时间
          total_rows: number       // 已累计同步行数
        }
      }
    }
  }
}
```

同步语义：
- `last_timestamp = 0` → 全量回填，从最早可用数据开始拉取
- `last_timestamp > 0` → 增量同步，从该时间戳往后拉

## 同步调度流程

```
SyncManager.run()

1. 加载 sync.state
2. 读取 sync.config.yaml 获取市场配置
3. 按 (exchange, interval) 确定同步顺序（大周期优先，减少数据量）
   → 1d → 4h → 1h → 15m → 3m

for each (exchange, symbol, interval):
  4. 读取 last_timestamp
  5. 调用 DataSourcePlugin.fetchHistorical()：
     - from=last_timestamp, to=now (增量)
     - 若 last_timestamp=0，分页拉取全部历史
  6. 批量写入 DuckDB（每批 500-1000 行，INSERT OR REPLACE）
  7. 更新 sync.state 并写回文件

8. 输出同步报告（成功数、失败数、耗时）
```

### A 股同步策略（TickFlow）

| 属性 | 值 |
|------|-----|
| 周期 | `1d` |
| 回填范围 | 上市首日 → 昨天 |
| 回填方式 | 按 count 分页，每批 500 根 |
| 增量时机 | 每天 18:00 后（收盘 + 数据确认） |
| 涉及表 | `kline_a`, `stock_info` |

### 数字货币同步策略（OKX）

| 属性 | 值 |
|------|-----|
| 周期 | `3m`, `15m`, `1h`, `4h`, `1d` |
| 回填范围 | 合约上线日 → 现在 |
| 回填方式 | 按时间窗口分页，每页 300 根 |
| 增量时机 | 每小时一次，或每天固定时间 |
| 涉及表 | `kline_crypto` |

## Scanner 集成方案

新增包 `market-data-local`，实现 `DataSourcePlugin` 接口：

```typescript
class LocalDataSourcePlugin implements DataSourcePlugin {
  id = 'local'

  async fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]> {
    const rows = await db.query(`
      SELECT * FROM kline_crypto
      WHERE exchange = $exchange
        AND symbol = $symbol
        AND "interval" = $interval
        AND timestamp_start >= $from
        AND timestamp_start < $to
      ORDER BY timestamp_start
    `, { exchange, symbol, interval, from, to })

    return rows.map(row => ({
      type: 'candle',
      meta: { source: 'local', symbol, timestamp: row.timestamp_start },
      payload: { interval: row.interval, open: row.open,
                 high: row.high, low: row.low, close: row.close,
                 volume: row.volume }
    }))
  }
}
```

Scanner 只需在注册时切换数据源：

```typescript
// 之前：registry.register('okx', new OkxPlugin(config))
// 之后：registry.register('local', new LocalDataSourcePlugin())
```

## 配置模型

```yaml
# data/market-data-sync/sync.config.yaml
exchanges:
  TICKFLOW:
    enabled: true
    intervals: ['1d']
    symbols: 'all'
    backfill:
      batch_size: 500
      max_concurrent: 5

  OKX:
    enabled: true
    intervals: ['3m', '15m', '1h', '4h', '1d']
    symbols: 'all'
    backfill:
      batch_size: 300
      max_concurrent: 3
    incremental:
      interval_minutes: 60
```

## 包结构

```
packages/market-data-sync/
  src/
    index.ts              # 公开导出
    cli.ts                # 命令行入口
    sync-manager.ts       # 核心编排逻辑
    sync-state.ts         # 同步状态管理（读写 JSON）
    config.ts             # 配置加载解析
    source/
      base.ts             # SourceAdapter 抽象类
      okx-source.ts       # OKX 同步适配
      tickflow-source.ts  # TickFlow 同步适配
    sink/
      db-writer.ts        # DuckDB 批量写入
  package.json
  tsconfig.json

packages/market-data-local/
  src/
    index.ts              # 公开导出
    local-plugin.ts       # LocalDataSourcePlugin 实现
    db.ts                 # DuckDB 连接管理
  package.json
  tsconfig.json
```

## 文件结构

```
trading-agents/
  data/market-data-sync/                  ← 数据目录（gitignore）
    kline.db                  ← DuckDB 数据库
    sync.state                ← 同步进度跟踪
    sync.config.yaml          ← 同步配置

  packages/market-data-sync/  ← 同步管道
  packages/market-data-local/ ← 本地数据源插件

  apps/scanner/               ← Scanner（仅改注册行）
```

## 实施阶段

| 阶段 | 内容 | 交付物 |
|------|------|--------|
| **Phase 1** | DuckDB 存储层 — 建表、连接管理、批量写入 | `db-writer.ts`, Schema SQL |
| **Phase 2** | 同步管道 — 从 OKX/TickFlow 拉取数据到 DuckDB | `sync-manager.ts`, 各 Source Adapter |
| **Phase 3** | Scanner 集成 — `LocalDataSourcePlugin` 实现 | `local-plugin.ts`, Scanner 注册行修改 |
| **Phase 4** | 定时调度 & 监控 — 配置化增量同步、状态查询 CLI | CLI 命令, 文档 |

## 非目标

- 不做实时 WebSocket 订阅写入（仅通过 REST API 定时同步）
- 不做跨交易所数据校准/仲裁
- 不做数据清洗（信任 API 原始数据）
- 不做复权计算（依赖 API 返回的复权因子）
