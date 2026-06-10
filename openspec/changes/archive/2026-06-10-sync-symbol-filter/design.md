## Context

`market-data-sync` 包负责将远程数据源（OKX、TickFlow）的 K 线数据拉取到本地 DuckDB。当前工作流：

1. CLI 调用 `SyncManager.run(exchange?, interval?)`
2. `syncExchange()` 从 `SyncSource.fetchSymbols()` 获取全部标的
3. 遍历全部标的 × 配置的周期，逐标的拉取并写入
4. 写入前通过 `SyncStateManager.getLastTimestamp()` 判断已有数据，仅拉取新数据

用户需要两个增强：

- **按标的过滤**：跳过不关心的标的，节省时间
- **全量回填开关**：增量模式虽好，但用户有时需要强制重拉所有数据（如修正历史数据）

## Goals / Non-Goals

**Goals:**
- CLI 支持 `--symbol BTC-USDT --symbol ETH-USDT` 传入标的白名单
- CLI 支持 `--full` 开关，传入后忽略已有同步状态，从 0 开始拉取
- SyncManager API 层同步扩展参数
- 向后兼容：不传新参数时行为完全不变

**Non-Goals:**
- 不修改数据源适配器（OkxSource / TickFlowSource）
- 不修改 DuckDB 写入器
- 不修改配置文件格式
- 不涉及定时调度或 watch 模式

## Decisions

| 决策 | 选项 | 选择理由 |
|------|------|---------|
| `--symbol` 传参方式 | 重复传入 vs 逗号分隔 | 选择**重复传入**（`--symbol A --symbol B`），与 Unix CLI 惯例一致，避免引号转义问题 |
| 标的匹配方式 | 精确匹配 vs glob/wildcard | **精确匹配**。glob 匹配增加复杂性且当前无此需求，后续可按需扩展 |
| `--full` 实现 | 重置 `SyncStateManager` session vs 删除数据库重建 | **重置 session**。删除数据库开销大且危险，重置 session 后 `from=0` 自然全量回拉，`INSERT OR IGNORE` 保证幂等 |
| 空 `symbolsFilter` 语义 | 不同步任何标的 vs 同步全部 | **同步全部**（`undefined | []` 视为不过滤），与 SQL 的 "空 IN 子句" 语义一致 |

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| `--symbol` 传了不存在于该 exchange 的标的 | 静默忽略（取交集不会包含），最终 `symbolCount=0` 用户可通过日志感知 |
| `--full` 重拉了大量数据，时间较长 | 属于用户主动操作，预期内；打印实时报告展示进度 |
