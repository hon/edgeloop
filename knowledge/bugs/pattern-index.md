# Bug 根因模式库

> **目的**：按根因模式分类已知 Bug，让 AI 在排查时能识别同类问题。
>
> 最后更新: 2026-07-19（BUG-011 追加：单一净值游标无法处理交错开平仓 + fill_sz 回退不可靠 + 浮点残差阻断归零；关联 lesson-045）

## 模式索引

| # | 模式 | 症状 | 根因 | 影响领域 |
|---|------|------|------|---------|
| 001 | [DuckDB 并发写入导致索引损坏](#bug-001duckdb-并发写入导致索引损坏) | `Invalid bitmask for FixedSizeAllocator`，数据库永久失效 | pause/resume 竞态导致两个 DuckDBWriter 同时打开同一 `.duckdb` 文件 | 数据管道 |
| 002 | [金融市场时间计算未考虑本地规则](#bug-002金融市场时间计算未考虑本地规则) | 有收盘时间的市场在收盘后多算"待同步"bar | 用 `Date.now()` 挂钟时间而非市场有效时间计算 | 编排与AI → ✅ 已根本修复（fix-a-stock-pending-bars-algorithm） |
| 003 | [静默提前返回阻断数据路径](#bug-003静默提前返回阻断数据路径) | PYTDX 增量同步始终返回空，无报错无数据写入 | `fetchKlines` 中 `if (_from > 0) return []` guard clause 静默阻断增量路径 | 数据管道 |
| 004 | [调用链配置传播缺口导致修复失效](#bug-004调用链配置传播缺口导致修复失效) | A 股收盘后 `estimatedMissingBars` 与 BUG-002 相同症状，尽管 `getEffectiveNow()` 已实现 | 调用方未传递 autoSync 配置给 `aggregateIntervalStatus` | 数据管道、编排与AI → ✅ 已修复 |
| 005 | [跨日时间窗口截断导致待同步归零](#bug-005跨日时间窗口截断导致待同步归零) | A 股收盘后待同步显示为 0，即使上一个交易日数据尚未同步 | clamp 逻辑只检查 bar 是否在收盘时间后，未检查 bar 是否来自当天 | 编排与AI、数据管道 → ✅ 已根本修复（fix-a-stock-pending-bars-algorithm） |
| 006 | [状态真相源与持久化层分离导致漂移](#bug-006状态真相源与持久化层分离导致漂移) | 增量同步"正常运行"但 PG 中大部分标的数据缺失 | state 文件与 DB 平行作为进度真相源，无事务性保证（PG 重置、中断、个别失败后漂移） | 数据管道、编排与AI → ✅ 已根本修复（db-driven-sync-state） |
| 007 | [postgres.js 多行 INSERT 超过 PG 参数上限](#bug-007postgres-js-多行-insert-超过-pg-参数上限) | `MAX_PARAMETERS_EXCEEDED: Max number of parameters (65534) exceeded`，同步流程正常但写入 PG 失败 | postgres.js 将每行每列转为 SQL 参数，大批量数据 × 列数 > 65534 触发 PG 硬限制 | 数据管道 |
| 008 | [脏时间字段导致 postgres.js 批量插入崩溃](#bug-008脏时间字段导致-postgresjs-批量插入崩溃) | `RangeError: Invalid time value`，整批 INSERT 失败（订单路径）/ 静默写 epoch 0（fills 路径） | 外部 API 时间字段缺失/空串/非数字 → `new Date(unknown)` 静默返回 `Invalid Date` → postgres.js 序列化 `Date.toISOString()` 抛 RangeError | 数据管道 → ✅ 已修复（fix-sync-orders-invalid-time） |
| 009 | [OKX 拆单时订单层 fill_sz 汇总不全导致 RoundTrip 缺失](#bug-009okx-拆单时订单层-fill_sz-汇总不全导致-roundtrip-缺失) | RoundTrip 结算器不生成已平仓单的 RoundTrip（OKX 后台显示已平仓，但 round_trips 表无记录） | OKX `/trade/orders-history` 的订单层 `fillSz` 在拆单时汇总不全（实测 16:05 sell 真实成交 170，订单层只记 156）→ 净持仓算成 +43 未归零 → 不切分 | 交易域 → ✅ 已修复（fix-roundtrip-fills-based-qty） |
| 010 | [settleOneRoundTrip 方向写反导致 short 组 pnl=0 + 时间颠倒](#bug-010settleroundtrip-方向写反导致-short-组-pnl0--时间颠倒) | short 组 RoundTrip 的 net_pnl=0 且 entry_time > exit_time（时间倒挂） | `settleOneRoundTrip` 写死 `entryOrders = side==='buy'`、`exitOrders = side==='sell'`，仅对 long 正确；short 相反（sell 开空/buy 平空）→ entry/exit 颠倒、pnl 取错单（sell 单 pnl=0）→ 走回退公式得 0 | 交易域 → ✅ 已修复（fix-roundtrip-short-direction） |
| 011 | [单一净值游标无法处理交错开平仓 + fill_sz 回退不可靠 + 浮点残差阻断归零](#bug-011单一净值游标无法处理交错开平仓--fill_sz-回退不可靠--浮点残差阻断归零) | round_trips 比 OKX 历史订单页少若干笔（VIRTUAL×2 / PUMP×2 / BTC / BNB 缺失），前端「选择交易」列表与平台不一致 | (1) 单一累计净值游标遇交错开平仓（开A→开B→平B→平A）会合并为多笔中的一笔、丢弃其余；(2) 2 天窗口外 trade_fills 缺失时回退 fill_sz，BNB 94/125 使净持仓算成未归零 → 整组丢失；(3) 浮点累加残差（如 0.09）使 Math.abs(remaining)===0 严格判定永不归零 → 本应闭合的交易不结算 | 交易域 → ✅ 已修复（fix-roundtrip-settler-missing-trades，改用 LIFO 持仓账本 + 1e-9 容差 + fills 缺失回落 fill_sz 本身） |

### BUG-007：postgres.js 多行 INSERT 超过 PG 参数上限

- **症状**：同步流程正常（数据源成功返回、分页循环正常工作），但调用 `PgWriter.insertAStock()` 时抛出 `MAX_PARAMETERS_EXCEEDED: Max number of parameters (65534) exceeded`。具体表现为目标标的开始同步后立即报错退出，同步后续标的也无法继续。
- **根因**：postgres.js 的 `this.sql(values, ...columns)` 将每行对象的每个属性转为独立 SQL 参数（`$1, $2, ..., $N`）。PostgreSQL 硬限制每个查询最多 **65534** 个参数。当单次 INSERT 行数 × 列数 > 65534 时，PG 拒接该查询。PytdxAdapter.fetchKlines() 对 `1D` 周期返回最多 5000 行 × 14 列 = 70000 参数，触发此限制。
- **修复原则**：
  1. 所有 postgres.js 多行 INSERT 在组装 SQL 前必须按参数数分批：每批行数 = `floor(安全上限 / columnsPerRow)`
  2. PostgreSQL 参数硬限制 65534，留 50% 余量，安全上限设为 30000
  3. 此限制具通用性——任何调用 insertXxx 传入大量行的路径都可能触发，不应只修复特定 insert 方法
  4. 工具函数 `chunkRows<T>(rows, columnsPerRow)` 可复用，batch chaining 是纯防御性逻辑，不影响正确性
- **关联修复**：`src/data-storage/sync-engine/src/sink/pg-writer.ts` — 新增 `MAX_PG_PARAMS = 30000` + `chunkRows()` 工具函数，全部 7 个 insert 方法改用分批写入
- **关联经验**：[lesson-026](../lessons/lesson-026-postgres-js-max-parameters-exceeded.md)
- **影响领域**：[数据管道](../INDEX.md#领域数据管道-data-pipeline)

#### 踩坑事件：2026-06-27 — 代码已修但 dist 过期

- **现象**：`chunkRows` 代码于 2026-06-24 合并到 main，250 个测试全绿，但生产环境同步仍报 `MAX_PARAMETERS_EXCEEDED`
- **根因（与本 Bug 主根因不同）**：
  - `src/data-storage/sync-engine/package.json` 的 `main: "./dist/index.js"`，消费方（orchestrator 内部 import）实际加载的是 **dist 编译产物**，不是源码
  - orchestrator 自身用 tsx 跑源码（看不到 dist 过期），但 `import` workspace 包时仍走 package main
  - `pnpm build` 未执行，6月23日编译的旧 dist 仍在线上运行 → 不含 `chunkRows`
  - **代码已修 ≠ 运行环境已修**——双加载机制导致的隐性失效
- **修复措施**：`pnpm --filter @hon/edgeloop-market-data-sync build` 重建 dist + 重启 orchestrator
- **关联经验**：[lesson-028](../lessons/lesson-028-dist-rebuild-required-after-fix.md) — 修复合并到 main 后必须重建 workspace 包的 dist/
- **预防措施**：
  1. 把"重建所有受影响包的 dist"加入 `/openspec-archive-change` / `finishing-a-development-branch` skill 的合并后 checklist
  2. 长期方向：统一加载机制（要么全 tsx 跑源码，要么全 dist 编译产物）
  3. 端到端验证必须包含"重建 + 重启 + 触发真实路径"三步
- **状态说明**：BUG-007 主根因（postgres.js 参数膨胀）代码层面已修，但**不应轻率标记 ✅ 已根本修复**——本次事件证明"代码修复"与"运行环境修复"之间存在 dist 同步鸿沟，需结合 lesson-028 的部署流程一起完成才能算彻底闭环

## 添加规则

当修复一个 Bug 后发现根因属于**可复现的模式**：

1. 在本文档的「模式索引」表中追加一行
2. 在下面按编号展开详细描述
3. 在 `knowledge/INDEX.md` 中对应领域的「已知陷阱」小节追加链接

## 模式详情

### BUG-001：DuckDB 并发写入导致索引损坏

- **症状**：`Invalid bitmask for FixedSizeAllocator` → `FATAL: database has been invalidated`。DuckDB 数据库文件永久失效，所有读写操作失败。
- **根因**：异步清理与锁检查的时序竞态。pause handler 返回 HTTP 200 时，旧 run-stream handler 的 `db.close()` 尚未执行，但 `acquireLock()` 仅检查 `state !== 'running'`（此时 state 已被 pause handler 改为 `'paused'`），导致新同步请求立即获取锁并创建新的 `DuckDBWriter` 打开同一文件。两个连接并发访问 `.duckdb` 文件，违反 DuckDB 的单写入者约束。
- **修复原则**：
  1. 资源清理状态（`cleaningUp`）应与业务状态（`state`）解耦，分别管理
  2. 任何异步 handler 在析构资源期间，锁检查必须同时考虑业务状态和资源状态
  3. 异常路径必须覆盖资源释放，避免清理标志永久卡住
  4. DuckDB 的打开/关闭操作必须有应用层互斥保护
- **关联修复**：`src/ai-orchestrator/server/src/routes/admin.ts` — 新增 `SyncSession.cleaningUp` 标志位
- **关联经验**：[lesson-012](../lessons/lesson-012-duckdb-concurrent-pause-resume.md)
- **影响领域**：[数据管道](../INDEX.md#领域数据管道-data-pipeline)

### BUG-002：金融市场时间计算未考虑本地规则

- **症状**：有固定收盘时间的市场（A 股）在收盘后，`estimatedMissingBars` 被大幅高估。例如 17:00 时 `5m` 周期多算 24 个 bar。
- **根因**：`aggregateIntervalStatus()` 用 `Date.now()` 作为"当前有效时间"锚点计算待同步 bar 数。对有收盘时间的市场，收盘后不再产生新 K 线，但 `Date.now()` 仍在前进，导致 `(Date.now() - lastTimestamp) / intervalMs` 产生额外的虚拟 bar。
- **修复原则**：
  1. 时间计算必须知道"时间对谁而言"——Crypto 用 `Date.now()`，A 股用 `min(Date.now(), 收盘时间)`
  2. 市场规则（收盘时间、交易日历）应通过配置注入，不应硬编码
  3. `Date.now()` 是挂钟时间，不是"有效交易时间"——尤其不能用于金融时间窗口计算
- **关联修复**：`src/ai-orchestrator/server/src/routes/admin.ts` — 新增 `getEffectiveNow()` 函数
- **关联经验**：[lesson-014](../lessons/lesson-014-market-aware-time.md)
- **影响领域**：[编排与AI](../INDEX.md#领域编排与-ai-orchestration)

### BUG-003：静默提前返回阻断数据路径

- **症状**：PYTDX 增量同步始终返回空数据，同步进度不推进。看似"正常运行"但无任何数据写入。
- **根因**：`PytdxAdapter.fetchKlines()` 在 `_from > 0` 时直接 `return []`，认为 pytdx 不支持按时间范围增量查询，返回空数组可避免 SyncManager 分页循环无限执行。但实际上 filter 逻辑能正确按时间范围过滤，guard clause 静默阻断了所有增量同步请求。
- **修复原则**：
  1. Guard clause 不应静默返回空数据阻断已知的数据路径——至少应 log.warn 并记录上下文
  2. 对数据流中的"有注释的空返回"保持警惕：注释解释"为什么返回空"有时反而是 bug 信号
  3. 数据源 adapter 的 fetchKlines 方法应在文档中明确说明时间范围过滤的职责边界
- **关联修复**：`src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts` — 移除 `if (_from > 0) return []`
- **关联经验**：[lesson-019](../lessons/lesson-019-silent-data-flow-block.md)
- **影响领域**：[数据管道](../INDEX.md#领域数据管道-data-pipeline)、[编排与AI](../INDEX.md#领域编排与-ai-orchestration)

### BUG-004：调用链配置传播缺口导致修复失效

- **症状**：`GET /api/v1/admin/sync/status/:exchange` 端点在有收盘时间的市场（A 股）收盘后 `estimatedMissingBars` 被高估——与 BUG-002 相同症状，尽管 `getEffectiveNow()` 已实现。
- **根因**：`aggregateIntervalStatus()` 已新增 `autoSyncConfig` 参数用于 `getEffectiveNow()`，但调用方 `admin.ts` 路由 handler 未读取配置文件并传递该参数，导致 `autoSyncConfig` 始终为 `undefined`，`getEffectiveNow()` 回退到 `Date.now()`。
- **修复原则**：
  1. 新增函数参数后，必须检查所有调用方是否传递了该参数（grep 调用点）
  2. 配置驱动的修复应验证配置是否从源（配置文件）→ 中间层 → 最终消费者完整传递
  3. Interface/function 签名中的可选参数不等于"可以不传"——需逐调用点确认默认行为是否符合预期
- **关联修复**：`src/ai-orchestrator/server/src/routes/admin.ts` — 读取 autoSync 配置传递给 `aggregateIntervalStatus`
- **关联经验**：[lesson-019](../lessons/lesson-019-silent-data-flow-block.md)
- **影响领域**：[数据管道](../INDEX.md#领域数据管道-data-pipeline)、[编排与AI](../INDEX.md#领域编排与-ai-orchestration)

### BUG-005：跨日时间窗口截断导致待同步归零

- **症状**：A 股市场收盘后，`/admin/#/overview` 和 `/admin/#/sync` 页面 PYTDX 的 1h 和 1D"待同步"显示为 0，尽管上一个交易日的 bar 已同步到收盘，今天的 bar 尚未同步。
- **根因**：`aggregateIntervalStatus()` 的 A 股特殊处理 clamp 逻辑只检查了 `lastBarLocal >= closeLocalMs`（最后一个同步 bar 是否在**其所在日**的收盘时间或之后），但没有检查 `lastBarDay` 是否等于今天。当 bar 来自前一个交易日（如周五 15:00）而今天（周一）尚未同步，clamp 仍然触发，将 `effectiveNow` 回退到周五的时间戳，使 `Math.floor((effectiveNow - lastTimestamp) / ms)` 算出 0。
- **修复原则**：
  1. 时间窗口截断操作在涉及"天"粒度时必须检查 day boundary，不能仅检查时间大小
  2. 金融时间计算中，"bar 时间 ≥ 当天收盘时间 → 无待同步"这个推断仅在 bar 来自**今天**时成立
  3. 日期相关的 clamp/snap 操作建议始终保留一个"是否同一天"的守卫条件
- **关联修复**：`src/ai-orchestrator/server/src/routes/admin.ts` — `aggregateIntervalStatus()` 新增 `lastBarDay === todayDay` 检查
- **关联经验**：[lesson-014](../lessons/lesson-014-market-aware-time.md)
- **影响领域**：[编排与AI](../INDEX.md#领域编排与-ai-orchestration)、[数据管道](../INDEX.md#领域数据管道-data-pipeline)

### BUG-006：状态真相源与持久化层分离导致漂移

- **症状**：增量同步"正常运行"，管理后台显示进度正常推进，但 PG 中对应标的的实际行数远少于预期。具体受害案例（OKX 1D，2026-06-22 复盘）：state 记录每个标的已同步到 2026-06-12，但 PG 中仅 BTC/ETH 有完整数据，其余 386 个标的仅有 4 根日线。
- **根因**：`SyncManager` 历史上使用 `sync.state.json` 文件作为"已同步时间戳"的**决策真相源**，PG 作为**事后写入目标**——两个真相源记录同一事实但无事务性绑定。漂移路径有四：
  1. **PG 容器被重建** — `docker compose down -v` 清空数据卷后，state 文件未同步删除，增量从旧时间戳开始，跳过所有"已同步"历史数据
  2. **同步中途中断** — 中断前已处理的 symbol 写入了新时间戳，中断后未处理的 symbol 仍保留旧时间戳，重启后只增量未完成的
  3. **个别失败变永久跳过** — 某标的某周期 API 临时故障后写入了错误 state，后续增量永远跨过该缺口
  4. **管理后台显示失真** — admin 页面从 state 计算行数而非 `COUNT(*)`，运维误判同步健康度
- **修复原则**：
  1. **进度/状态决策点必须从持久化层（DB）派生**——DB 是事实唯一持有者；JSON state 文件、内存变量都是派生数据
  2. **派生数据与源数据之间的不一致是必然**——架构上必须接受"派生数据可能过期"，保证关键决策不依赖过期数据
  3. **`DbWriter` 接口扩展** `getMaxTimestamp(exchange, symbol, interval): Promise<number | null>`，从 PG 直接 `SELECT MAX(timestamp_start)`
  4. **`SyncManager.syncSymbol` 改用** `db.getMaxTimestamp(...)` 替换 `state.getLastTimestamp(...)`，state 文件**继续写入但仅作展示缓存**
  5. **管理后台/监控指标的真相源**应与决策真相源保持一致——两者都用 DB 避免"看板上显示正常但实际数据缺失"
- **关联修复**：`src/data-storage/sync-engine/src/sink/types.ts` — `DbWriter` 接口新增 `getMaxTimestamp`；`src/data-storage/sync-engine/src/sink/pg-writer.ts:335-356` — 实现 `getMaxTimestamp`（查 `kline_crypto` 和 `kline_a`）；`src/data-storage/sync-engine/src/sync-manager.ts` — `syncSymbol` 改用 `db.getMaxTimestamp`
- **关联经验**：[lesson-021](../lessons/lesson-021-single-source-of-truth-for-sync-state.md)
- **关联 spec**：[data-storage--sync-engine--db-driven-sync](../../openspec/changes/archive/2026-06-23-db-driven-sync-state/specs/data-storage--sync-engine--db-driven-sync/spec.md)
- **影响领域**：[数据管道](../INDEX.md#领域数据管道-data-pipeline)、[编排与AI](../INDEX.md#领域编排与-ai-orchestration)

### BUG-008：脏时间字段导致 postgres.js 批量插入崩溃

- **症状**：`sync:orders` 全量同步时偶发整批 INSERT 失败，错误信息为
  `RangeError: Invalid time value`（stack trace 指向 postgres.js / pg 协议层，**不指向 `new Date` 调用方**）。
  `sync:fills` 路径若序列化走 `string` 旁路会静默写 `1970-01-01T00:00:00Z`（epoch 0），
  同样需要防御性解析。
- **根因**：OKX 历史订单 / 成交的 `cTime` / `uTime` / `fillTime` 字段实际数据中存在
  缺失（`undefined`）、空串（`''`）、非数字字符串（如 `'N/A'`）等脏值。
  `new Date(unknown)` 不抛错，静默返回 `Invalid Date` 对象。
  错误推迟到 postgres.js 序列化阶段：`Date.toISOString()` 抛 `RangeError`，
  导致整批 INSERT 失败——一条脏数据让全量订单 / 成交同步中断。
- **修复原则**：
  1. 所有外部时间字段进入 PG `TIMESTAMPTZ` 列前必须经防御性解析：`Number()` 转换 + `isNaN` 兜底，
     非法值置 `NULL` 而非抛错
  2. 防御性解析必须在 **mapper 层**完成，不能在 writer 层——postgres.js 序列化阶段已不检查 `Date` 有效性
  3. `raw_json` 必须保留原始 payload：`TIMESTAMPTZ` 置 `null` 后原始值仍可复盘
  4. 工具函数 `toSafeTimestamp(value: unknown): Date | null` 可复用，统一兜底模式
  5. 此模式通用：未来任何外部 API 时间字段 → PG 写入路径都应复用 `toSafeTimestamp`
- **关联修复**：`src/data-storage/sync-engine/src/archive/archive-service.ts` —
  新增 `toSafeTimestamp()` 辅助函数（line 65-70），
  `syncFills`（line 261）和 `syncOrders`（line 319-320）的 3 个时间字段统一替换
- **关联经验**：[lesson-042](../lessons/lesson-042-external-api-timestamp-defensive-parsing.md)
 - **关联修复变更**：[fix-sync-orders-invalid-time](../../openspec/changes/archive/2026-07-19-fix-sync-orders-invalid-time/)
- **影响领域**：[数据管道](../INDEX.md#领域数据管道-data-pipeline)

### BUG-009：OKX 拆单时订单层 fill_sz 汇总不全导致 RoundTrip 缺失

- **症状**：用户在 OKX 后台确认某笔订单已平仓（如 VIRTUAL-USDT 北京时间 7/18 00:04 开仓 → 00:05 平仓），但 `round_trips` 表无对应 RoundTrip。settler 运行正常、无报错。
- **根因**：`round-trip-settler` 用 `trade_orders.fill_sz`（来自 OKX `/trade/orders-history` 的订单层 `fillSz`）累加算净持仓。当 OKX 把一笔订单拆成多笔成交时，订单层 `fillSz` 汇总不全——实测 16:05 的 sell 订单真实成交 170（trade_fills 明细 2+8+2+2+156），但 `trade_orders.fill_sz` 只记 156。净持仓算成 +43（未归零），settler 判定"仍持仓"正确不切分，但真实持仓已归零。
- **修复原则**：
  1. 净持仓的权威成交量来源必须是 `trade_fills.fill_qty`（成交明细，每行一笔成交），而非订单层汇总字段。
  2. `runOnce` 主查询用 `LEFT JOIN (SELECT order_id, SUM(fill_qty) FROM trade_fills GROUP BY order_id)` 替换 `fill_sz`，取 `COALESCE(real_fill, 0)` 兜底。
  3. `trade_orders` 仍提供定价/时间/复盘字段（avg_px/pnl/fee/c_time/u_time/order_id），仅成交量被修正。
  4. 此模式具通用性——任何依赖交易所"订单层汇总字段"算量的逻辑都可能因拆单失真，应一律以成交流水为准。
- **关联修复**：`src/services/trading/server/round-trip-settler.ts` — `runOnce` SQL 改为 JOIN trade_fills 汇总；`src/services/trading/server/test/round-trip-settler.test.ts` 新增 2 个拆单用例。
- **关联经验**：[lesson-043](../lessons/lesson-043-exchange-order-fill-qty-authoritative.md)
- **关联修复变更**：[fix-roundtrip-fills-based-qty](../../openspec/changes/archive/2026-07-19-fix-roundtrip-fills-based-qty/)
- **影响领域**：[交易域](../INDEX.md#领域交易域-trading)

### BUG-010：settleOneRoundTrip 方向写反导致 short 组 pnl=0 + 时间颠倒

- **症状**：`round_trips` 中 short 组（BTC/SOL/PUMP 等）的 `net_pnl=0`、`entry_time > exit_time`（时间倒挂，钻取明细时顺序错乱），而 OKX 后台显示这些单已平仓且有盈亏。long 组完全正常。
- **根因**：`round-trip-settler.ts` 的 `settleOneRoundTrip` 写死 `entryOrders = side==='buy'`、`exitOrders = side==='sell'`，仅对 `pos_side='long'` 正确。`pos_side='short'` 方向相反（sell 开空 / buy 平空）→ entry/exit 颠倒，`net_pnl` 误取写死的 sell 单（`pnl` 恒为 0，真实盈亏在 buy 平仓单上）→ 走 `closeNotional - openNotional - fees` 回退公式仍得 0；`entry_time`/`exit_time` 也跟随写反的方向取错。
- **修复原则**：
  1. 开平仓方向 SHALL 由 `pos_side` 推导：`long` → (openSide=buy, closeSide=sell)；`short` → (openSide=sell, closeSide=buy)。不得写死 `side`。
  2. `entryOrders`/`exitOrders` 过滤、`entry_time`(openSide 单 c_time)、`exit_time`(closeSide 单 u_time)、`net_pnl`(closeSide 单 pnl) 全部跟随推导方向。
  3. notional 回退公式 `closeNotional - openNotional - fees` 的 `open`/`close` 取数也跟随方向（openSide 单算 openNotional，closeSide 单算 closeNotional）。
  4. **回归警示**：本 bug 的修复与 BUG-009(fills 汇总) 同一文件同一 `runOnce` 查询——BUG-009 修复时误把 `COALESCE(f.real_fill, 0)`，导致 OKX `trade_fills` 窗口外旧单（无匹配）净持仓算成未归零 → 整组丢失。正确兜底必须是 `COALESCE(f.real_fill, t.fill_sz::numeric)`：有成交明细以明细为准，无明细回落**订单层 fill_sz 本身**（旧算法数据源），绝不能回落 0。
- **关联修复**：`src/services/trading/server/round-trip-settler.ts` — `settleOneRoundTrip` 按 `posSide` 推导 `openSide`/`closeSide`；`runOnce` 的 fills 兜底从 `0` 改回 `t.fill_sz::numeric`。`src/services/trading/server/test/round-trip-settler.test.ts` — 新增 short/long 方向用例 + 修正 fills 回落用例。
- **关联经验**：[lesson-044](../lessons/lesson-044-roundtrip-direction-by-posside-and-fills-fallback.md)
- **关联修复变更**：[fix-roundtrip-short-direction](../../openspec/changes/archive/2026-07-19-fix-roundtrip-short-direction/)
- **影响领域**：[交易域](../INDEX.md#领域交易域-trading)

### BUG-011：单一净值游标无法处理交错开平仓 + fill_sz 回退不可靠 + 浮点残差阻断归零

- **症状**：`/api/summary/round-trips` 返回的笔数比 OKX 历史订单页少——实测缺失 VIRTUAL×2 / PUMP×2 / BTC / BNB 共 6 笔已平仓记录。前端「选择交易」下拉与平台对账不一致。
- **根因（三处叠加）**：
  1. `runOnce` 用单一「累计净值游标 + 精确归零」判断 RoundTrip 边界，遇交错开平仓（开A→开B→平B→平A）会把多笔合并为 1 笔、丢弃其余。VIRTUAL 7/18「开181→开170→平170→平181」即被合并，16:05 那笔丢失。
  2. 净值计算依赖 `trade_orders.fill_sz`，但 OKX 拆单时 orders 层 `fillSz` 汇总不全（BNB 实际 125/125，orders 记 94/125）→ 净持仓算成未归零 → 整组丢失。
  3. 归零判定用 `Math.abs(remaining) === 0` 严格相等，浮点累加残差（BTC 净 +0.09 量级）使本应闭合的交易永不归零 → 不结算。
- **修复原则**：
  1. 改用 **LIFO 持仓账本**：按 `(instrument_id, pos_side)` 分组、按 `c_time` 升序扫描，维护未平开仓栈（栈顶=最近开仓）；平仓单从栈顶依次冲抵，某开仓被完全冲抵（弹栈）即计入 `consumed`，该平仓单量耗尽且 `consumed` 非空时切出一个独立 RoundTrip。天然支持交错开平仓。
  2. **为何 LIFO 而非 FIFO**：复现 VIRTUAL 7/18「开181→开170→平170→平181」，LIFO 下平170 冲抵近期开仓 o2(170) 完整闭合 → RT#1 exit=16:05；平181 冲抵 o1(181) 闭合 → RT#2 exit=21:41，与 OKX 逐行 2 笔一致。FIFO 会把平170 冲抵最早开仓 o1(181)，残留 o1(11)+o2(170)，后续平181 合并为 1 笔（exit=21:41），**正是本次 bug 的表现**——故 FIFO 错、LIFO 对。
  3. 成交量权威来源 `trade_fills.fill_qty` 按 `order_id` 汇总（`real_fill`）；仅当某订单完全无 fills 时回退 `trade_orders.fill_sz` 本身（**不得回退 0**，否则窗口外旧单整组丢失）。冲抵量取 `real_fill ?? fill_sz` 与对手方实际量中**较小且非零**者，剩余量继续挂账。
  4. 归零/完全冲抵判定统一用 `Math.abs(remaining) < 1e-9` 容差；1e-9 远小于 OKX 最小变动单位 0.001，不会把真实未平持仓误判为归零。
  5. `exit_time` 兜底链 `u_time ?? c_time(平仓单)`，插入前 `::timestamptz` 强转，禁止 NULL。
- **关联修复**：`src/services/trading/server/round-trip-settler.ts` 全量重写为 LIFO 账本 + `settleOneRoundTrip`（接收 `consumed`/`entryTime`/`exitTime`，幂等键 `(instrument_id, side, exit_time)`）；`src/services/trading/server/test/round-trip-settler.test.ts` 新增 5 用例（交错拆 2 笔 / BNB fill_sz 偏小 / BTC 容差归零 / u_time NULL / 幂等）。
- **关联经验**：[lesson-045](../lessons/lesson-045-lifo-vs-fifo-position-matching.md)
- **关联修复变更**：[fix-roundtrip-settler-missing-trades](../../openspec/changes/archive/2026-07-19-fix-roundtrip-settler-missing-trades/)
- **影响领域**：[交易域](../INDEX.md#领域交易域-trading)

## 添加规则

当修复一个 Bug 后发现根因属于**可复现的模式**：

1. 在本文档的「模式索引」表中追加一行
2. 在下面按编号展开详细描述
3. 在 `knowledge/INDEX.md` 中对应领域的「已知陷阱」小节追加链接

## 模式详情

> 注：模式详情中各 BUG-00X 的详细条目见上方「## 模式详情」对应小节；本节仅作添加规则占位，实际详情已在上方展开。
