## Context

当前标的标识分散在 `kline_crypto`（exchange + symbol）和 `kline_a`（instrument_id + data_source）中，没有统一的标的元数据表。新功能（盘前检查、交易记录、未来风控/仓位管理）都需要引用具体标的，如果每个模块各自维护一份标的标识映射，会形成数据孤岛。

已有 `exchanges` 表（交易所元信息），但欠缺标的层。`stock_info` 表只覆盖 A 股且耦合数据源。

## Goals / Non-Goals

**Goals:**
- 新增 `instruments` 表作为所有标的的统一元数据真相源
- UUID 主键，供盘前检查、交易记录等新功能通过 FK 引用
- 写入 API（DbWriter.insertInstruments）供同步引擎回填或应用层调用
- 幂等建表，不破坏现有 schema

**Non-Goals:**
- 不为 `kline_crypto` / `kline_a` 加 FK 约束（存量数据不迁移）
- 不迁移 `stock_info` 的现有数据到 `instruments`（未来可考虑合并，但不在此变更范围内）
- 不涉及读取侧 API（查询层，留给后续消费方各自实现）

## Decisions

### 1. 表结构：扁平 + JSONB，不搞多态继承

```sql
CREATE TABLE IF NOT EXISTS instruments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exchange          VARCHAR(64)  NOT NULL,
    symbol            VARCHAR(64)  NOT NULL,
    market_type       VARCHAR(16)  NOT NULL CHECK (market_type IN ('crypto', 'a-stock')),
    instrument_type   VARCHAR(16)  NOT NULL CHECK (instrument_type IN ('spot', 'perpetual', 'future', 'option')),
    name              VARCHAR(256),
    status            VARCHAR(16)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'delisted')),
    metadata          JSONB        NOT NULL DEFAULT '{}',
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (exchange, symbol)
);
```

- 不加 `base_asset` / `quote_asset`：A 股不需要，crypto 可从 symbol 解析
- 不加 `data_source`：`stock_info` 按数据源区分的原因是不同来源数据可能冲突，而 `instruments` 是逻辑标的层，一个标的只应有一条记录
- `instrument_type` 的枚举预留了 `'option'`，当前无实际期权数据，但属于领域已知扩展点

### 2. 写入方法：DbWriter 接口新增 `insertInstruments`

与现有 `insertCrypto` / `insertAStock` 一致的批量 upsert 模式：
```ts
insertInstruments(rows: InstrumentsRow[]): Promise<void>
```
使用 `ON CONFLICT (exchange, symbol) DO NOTHING` 幂等写入。

### 3. 迁移文件：新增 `002-instruments.sql`

不与 `001-init.sql` 合并，保持迁移文件的原子性。`PgWriter.initialize()` 会自动执行所有 `*.sql` 迁移文件（按文件名升序）。

### 4. 存量数据不回填

初始数据让盘前检查等消费方在写入自身数据前自行调用 `insertInstruments` 确保标的记录存在。未来如需从已有 `kline_crypto` / `stock_info` 回填，可另写一次性的 seed 脚本。

## Risks / Trade-offs

- **增量数据一致性问题**：如果消费方创建检查记录前忘记先 `insertInstruments`，会出现孤立的 instrument_id。→ 在 API 层做守卫，创建检查记录时自动 upsert 标的
- **存量数据不合 One True Source**：`kline_crypto` 和 `kline_a` 的标的集合可能与 `instruments` 不同步 → Non-goal，不做强制一致性
- **`option` 类型当前未使用**：枚举值已纳入但无数据 → 属于领域已知扩展点，不做投机移除，也不做额外实现
