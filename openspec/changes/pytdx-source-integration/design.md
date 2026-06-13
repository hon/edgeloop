## Context

当前系统 A 股数据仅依赖 TickFlow 单一数据源。TickFlow 免费版限速严格（约 10 req/min），全量同步 5000+ 只 A 股日线数据耗时约 83 分钟。此外，系统未来唯一交易通道为招商证券，其底层行情系统为通达信——TickFlow 是第三方聚合平台，数据呈现与通达信存在偏差，回测结果可能在实盘交易中失真。

引入 pytdx（直连通达信行情主站的 Python 库）作为第二数据源，解决上述两个问题，并为后续更多信息服务商接入建立可扩展架构（参见 `syncing-engine-resilience.md` 的同步引擎弹性增强框架）。

## Goals / Non-Goals

**Goals:**
- 通过 Python 子进程模式接入 pytdx，获取 A 股 K 线和证券列表
- 建立两层数据架构：Canonical 层（标准化 OHLCV）+ Provider-Native 层（源原生数据），新源只需写 mapper + 建表
- 所有 Canonical 表新增 `data_source` 列，实现多源数据共存且可追溯
- 消费者层（LocalDataStore）支持按数据源过滤查询
- pytdx 提供 TickFlow 不支持的 **1h 周期** K 线

**Non-Goals:**
- 不在 Phase 1-2 实现 pytdx 的全量功能（财务/除权/行业分类归 Phase 3）
- 不改变 Crypto 数据源（OKX）的任何行为和 Schema
- 不在此变更中实现常驻进程连接池（留待 Phase 4 根据性能数据决定）

## Decisions

### D1: Subprocess Adapter 模式

**选择**：Node.js 通过 `execa` 派生子进程执行 Python 脚本，stdout 管道通信。

**备选方案**：
- ❌ **Python gRPC 服务**：需要额外服务进程管理，在开发阶段过度设计
- ❌ **WebAssembly / Pyodide**：pytdx 依赖 pandas + 原生 TCP socket，无法在 WASM 沙箱运行
- ✅ **execa 子进程**：零服务运维，一次执行一个请求，无状态。后续如需性能优化可无缝升级为常驻进程池

### D2: 两层数据架构 (Canonical + Provider-Native)

**选择**：分离标准化层（Layer 1）和源原生层（Layer 2）。

**理由**：不同服务商的独特数据（行业分类体系、财务指标口径）**本质不同**，不应强行塞进同一张表。Layer 1 只收敛"概念等价"的 OHLCV 数据（所有源的 K 线都是一回事），Layer 2 保留源本真（通达信行业分类 vs 东方财富概念板块 vs 同花顺财务指标）。

### D3: `data_source` 列而非 table-per-source

**选择**：在 Canonical 表中加 `data_source` 列，而非每个源独立建 Canonical 表。

**理由**：
- 查询时可 `WHERE data_source = 'PYTDX'` 选择特定源，也可 `GROUP BY` 跨源对比
- `UNIQUE` 约束包含 `data_source`，不同源的同一 K 线共存
- 未来新增 N 个数据源时，Schema 零增长

**权衡**：现有表的 `UNIQUE` 约束变更需要重建表（DuckDB 不支持在线改约束），通过迁移脚本处理。

### D4: `dataSource` 在 `ARawRow` 而非 `RawKlineRow` 基类

**选择**：`dataSource` 字段仅加入 `ARawRow`（A 股），不上提到 `RawKlineRow`（Crypto 共用基类）。

**理由**：Crypto 侧（OKX）当前不存在多源并存场景，在基类加字段会让所有 Crypto adapter 被迫传一个无意义的值。等 Crypto 也需要多源（如 Binance、Bybit）时再上提到基类。

### D5: NDJSON 通信格式

**选择**：Python 子进程 stdout 输出 Newline Delimited JSON（每行一个记录）。

**备选方案**：
- ❌ 整数组 JSON：5000 只日线 x 多年数据一次性加载到内存，可能触发 OOM
- ✅ NDJSON：可流式按行解析，内存友好。TypeScript 侧 `split('\n').filter().map(JSON.parse)`

### D6: 结构化错误层级

**选择**：定义 4 级错误类型（`PytdxConnectionError` / `PytdxTimeoutError` / `PytdxDataError` / `PytdxProcessError`），可重试和不可重试分离。

**理由**：遵循项目经验 `callback-to-promise-status-loss` 的原则——子进程通信边界传递结构化错误对象，上游重试逻辑根据错误类型判断是否可恢复。对齐 `sync-engine-resilience.md` 的 `withRetry` 范式。

## Risks / Trade-offs

| Risk | Mitigation |
|------|-----------|
| **Python 环境依赖**：pytdx 需要 Python ≥ 3.9 + pandas，增加项目环境复杂度 | 通过 `requirements.txt` 声明依赖；CI 中 `pip install -r requirements.txt`；README 中注明 Python 环境要求 |
| **通达信主站不稳定**：通达信行情服务器非官方公开 API，主站 IP 可能变更或宕机 | Python 脚本内置多个主站 IP，连接失败自动轮换；Phase 4 加入自动重试和健康检查 |
| **Schema 迁移风险**：UNIQUE 约束变更需要重建 `kline_a`、`adjust_factor_a`、`stock_info` 三张表 | 迁移脚本显式操作（`CREATE AS SELECT` → `DROP` → `RENAME`）；在非生产环境先行验证 |
| **type narrowing on `dataSource`**：`ARawRow.dataSource` 是无约束的 `string`，未来可能拼写错误 | 实现时使用字符串常量 `'PYTDX'` / `'TICKFLOW'`，在 adapter/mapper 中用共享常量避免硬编码 |
| **性能未知**：pytdx one-shot `execa` 模式的实际同步速度尚未测量 | Phase 2 优先验证日线同步性能；连接池模式仅作为 Phase 4 的条件性优化 |

## Open Questions

- [ ] **`stock_info` 主键策略**：当前设计采用 `(instrument_id, data_source)` 复合主键。如果各源间的 `stock_info` 高度重复（代码/名称/上市日期完全一致），是否应回退到单列主键 + 唯一源更新？——在 Phase 1 实现时根据实际数据差异评估
- [ ] **`pyproject.toml` vs `requirements.txt`**：Python 依赖声明文件的最终选择——在 Phase 2 创建 `fetcher.py` 时决定
- [ ] **通达信主站 IP 列表来源**：当前计划硬编码在 `fetcher.py` 中，后续是否需要配置文件化？——Phase 3.6 实现时决定
