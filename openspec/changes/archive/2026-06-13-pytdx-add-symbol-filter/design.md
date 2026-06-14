## Context

当前 PytdxAdapter 在 `fetchSymbols()` 中直接返回通达信全量证券列表（上海 + 深圳），不做任何过滤。而 TickFlow 源通过 `symbolFilter` 配置过滤了：
- 仅保留代码前缀为 `3`（创业板）、`6`（上证主板）、`0`（深证主板）的标的
- 排除名称含 `ST` 的标的
- 排除上市不足 180 天的标的（需 listing_date 字段）

为保持一致的数据质量和同步效率，PYTDX 源应使用相同的过滤规则。

### Current State

- `PytdxAdapter` 构造函数接受 `{ maxRetries?: number }`
- `fetchSymbols()` 返回全量标的，不做过滤
- Python `fetcher.py` 的 `securities` 子命令返回 `{ code, name, exchange }`
- `SymbolFilter` 类型已定义在 `config.ts`（与 `tickflow/types.ts` 中的定义一致）

### Constraints

- `fetcher.py` 的 `securities` 子命令当前返回 `code`、`name`、`exchange` 三字段
- 无 `listing_date` / 上市日期字段 → `minListedDays` 过滤暂不支持
- PytdxAdapter 使用 Python 子进程通信，`fetchSymbols()` 每次调用启动两个子进程（SH + SZ）

## Goals / Non-Goals

**Goals:**
- PytdxAdapter 构造函数支持 `symbolFilter` 配置参数
- `fetchSymbols()` 在返回前应用 `codePrefixes` 和 `excludeNamePatterns` 过滤
- cli.ts 注册 PYTDX 时传入与 TICKFLOW 相同的过滤规则
- sync.config.json 启用 PYTDX 日线（`1d`）同步

**Non-Goals:**
- 不实现 `minListedDays` 过滤（需扩展 fetcher.py 获取上市日期，留待后续）
- 不改变 PytdxAdapter 的 `fetchKlines()` 增量同步行为（仍仅支持全量回填）
- 不改变现有 TickFlow 的过滤行为

## Decisions

### Decision 1: 复用 config.ts 的 SymbolFilter 类型

**选择**：直接使用 `config.ts` 中已定义的 `SymbolFilter` 接口，而非在 `pytdx/types.ts` 中重新定义。

**理由**：
- `SymbolFilter` 已在 `config.ts` 中定义，与 sync.config.json 中的 `symbolFilter` 字段类型对齐
- 避免类型重复，PytdxAdapter 不新增独立的类型定义
- TickFlowAdapter 使用的是 `tickflow/types.ts` 中的同名类型，但两者的接口定义完全一致

### Decision 2: 仅在构造函数中接受 symbolFilter

**选择**：与 TickFlowAdapter 一致的构造函数注入方式，`PytdxAdapter` 构造函数签名为 `(config: { maxRetries?: number; symbolFilter?: SymbolFilter })`。

**理由**：保持两个 A 股适配器的使用模式一致，降低学习成本。

### Decision 3: 暂不实现 minListedDays 过滤

**选择**：本次不实现 `minListedDays` 过滤。

**理由**：
- fetcher.py 当前 `securities` 子命令只返回 `code`、`name`、`exchange`
- 获取上市日期需要额外调用 pytdx 的财务或行情接口，增加复杂度
- TickFlow 有此字段是因为其 API 提供了 `Instrument.ext.listing_date`
- `minListedDays` 是优化项而非功能必备，可以后续单独补充

### Decision 4: 过滤在 TypeScript 侧执行而非 Python 侧

**选择**：在 `PytdxAdapter.fetchSymbols()` 的返回路径上应用过滤。

**理由**：
- 过滤条件仅涉及 `code` 前缀和 `name` 字符串匹配，计算量极低
- 保持过滤逻辑在 TypeScript 侧统一，与其他 adapter 一致
- Python 子进程只负责数据获取，不负责业务过滤

## Risks / Trade-offs

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| Python 子进程拉取全量列表后再过滤，浪费带宽 | 全量 A 股约 5000 只，每次拉取耗时数秒 | 过滤由 fetchSymbols() 执行，频率低（仅在同步开始时调用一次）；后续可通过 `batchSize > 0` 走批量路径时不调用 fetchSymbols |
| filter 配置与 TICKFLOW 不一致时产生数据差异 | 策略可能基于不同数据源产生不同结果 | 已在 cli.ts 中硬编码为同一配置值，避免人为配置偏差 |
