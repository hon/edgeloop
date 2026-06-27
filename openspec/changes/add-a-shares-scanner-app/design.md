## Context

edgeloop 已有 crypto 市场 Scanner 前端应用（`@hon/edgeloop/crypto-ui`，`src/apps/crypto/web/`），通过 `services/scanner/`（端口 3000）执行技术指标扫描。A 股市场底层设施已就绪：TickFlow / 通达信数据同步（`kline_a` 表）、orchestrator 标的查询（`GET /api/v1/market/symbols?source=tickflow`）。

按架构总览 §2.1 分层职责口诀（v10，2026-06-27），新增市场的策略是「在 `apps/{market}/web/` 建 UI + 后端逻辑放 `services/` 复用」。本变更严格遵从此原则。

## Goals / Non-Goals

**Goals:**
- 创建 A 股市场专属 Scanner 前端应用 `@hon/edgeloop/a-shares-ui`
- 界面与交互逻辑与 crypto scanner 保持一致（共用 `shared/ui/` 组件库）
- 市场专有差异隔离在最小范围内：默认数据源、K 线周期、显示文本

**Non-Goals:**
- 不创建 `apps/a-shares/server/` — A 股无专属规则菜单需求，规则注册由 `strategy-signal/` 统一管理
- 不修改 `services/scanner/` — 后端完全复用
- 不修改 `shared/ui/` — 组件库已覆盖需求
- 不创建 `config/markets.json` — 待第一个消费它的变更一并创建

## Decisions

### D1: 复刻策略 — 目录结构完整复制，仅改市场专有项

选择复制 crypto scanner 的完整文件结构到 `apps/a-shares/web/`，然后修改市场专有内容，而非创建共享模板后派生子应用。

**理由**：
- 两个市场的 UI 未来可能显著分化（A 股需要 Level2 数据面板、筹码分布等），复制给各自独立演进的空间
- 单一模板 + 派生的方案在分化后会引入条件分支和配置复杂度，不如复制简洁
- 当前文件量小（~15 个源文件），复制成本可控
- 如果未来出现第三个市场，可以在三个实例中提取真正的共享模式

**备选（未选用）**：抽取「市场无关 Scanner 模板」→ `shared/ui/scanner-template/`，各市场通过 props 注入差异。此方案更 DRY，但在两个市场尚未证明稳定交集时过早抽象，容易产生错误假设。

### D2: 默认数据源 — `tickflow`

ScannerPage 的 `source` 常量设为 `'tickflow'`。

**理由**：TickFlow 覆盖 1m/5m/15m/30m/60m/1D/1W/1M 全周期，数据质量优于通达信，是 A 股扫描的首选数据源。通达信（`pytdx`）作为补充，未来可通过 `MarketSelector` 切换。

### D3: K 线周期 — 5 档 A 股常用周期

```
['5m', '15m', '30m', '1h', '1D']
```

与 crypto scanner 的 `['3m', '15m', '1h', '4h', '1D']` 差异：
- 移除 `3m`、`4h`（A 股无此粒度/不常用）
- 新增 `5m`、`30m`（A 股常用日内周期）

### D4: 扫描窗口（getScanDays）— 适配 A 股交易时段

A 股日交易时段 4 小时（9:30-11:30, 13:00-15:00），非 7×24。扫描窗口需更长时间跨度来获取足够 K 线：

| 周期 | Crypto | A-shares | 理由 |
|------|--------|----------|------|
| 1D | 90 天 | 365 天 | A 股有周末/节假日，365 天≈250 个交易日，足够 MACD（需 ~30 根日线） |
| 1h | 7 天 | 60 天 | A 股每天 4 根 1h K 线，60 天 ≈ 240 根 |
| 30m | — | 30 天 | 每天 8 根，30 天 ≈ 240 根 |
| 15m | 7 天（实际 4h） | 15 天 | 每天 16 根，15 天 ≈ 240 根 |
| 5m | — | 5 天 | 每天 48 根，5 天 ≈ 240 根 |

### D5: 端口 — 5175

`vite.config.ts` 端口设为 `5175`，避免与 crypto（5174）、admin（5174 — 待确认是否冲突）冲突。proxy target 同为 `http://localhost:3000`（services/scanner/）。

### D6: 包命名 — `@hon/edgeloop/a-shares-ui`

遵循现有模式：`@hon/edgeloop/{market}-ui`。

## Risks / Trade-offs

- **[R] 代码重复** → crypto 和 a-shares 的 ScannerPage、api/scan.ts、IntervalPicker 高度相似。短期可接受，待第三个市场出现时提取共享模式。
- **[R] 未来 MarketSelector 组件需要感知 a-shares app** → 当前 MarketSelector 在 shared/ui 中，如果硬编码了 crypto-only 的数据源列表，需要 props 化。本变更暂不处理，A 股 ScannerPage 暂不集成 MarketSelector（与 crypto 当前状态一致——hardcoded source）。
- **[T] A 股扫描窗口估算假定 4 小时交易时段** → 实际可能因节假日、临时休市而变化。这是所有 A 股相关功能的通用问题，不在此变更范围。
