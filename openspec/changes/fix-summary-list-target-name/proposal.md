## Why

`/summary` 列表「标的」列当前显示「—」+ 标的id（如 `VIRTUAL-USDT`），而非标的名。根因：`SummaryListPage` 用 `rt.instrument_name` 作标的名，该字段来自 `GET /api/summary/round-trips` 的 `LEFT JOIN instruments i ... i.name as instrument_name`。当 RoundTrip 的 `instrument_id` 在 `instruments` 表无匹配时（LEFT JOIN 返回 NULL），标的名变 NULL → 前端降级显示「—」。

项目内 `trading-journal/ledger` 页的「标的」列用 `getSymbolName(symbol)` 从 symbol 字符串推导标的名（如 `VIRTUAL-USDT` → `VIRTUAL/USDT`），**不依赖 instruments 表**，因此总能显示。用户明确要求该列与 ledger 页一致显示标的名。

## What Changes

- `SummaryListPage`：标的名来源由 `rt.instrument_name` 改为 `getSymbolName(rt.symbol)`（对齐 ledger 页）。
- 测试 mock 同步：标的名由 `getSymbolName` 推导，断言验证派生后的标的名文本。

## Capabilities

### New Capabilities
- _(无)_

### Modified Capabilities
- _(无 spec 文本变更；上一变更已约定「标的名列显示标的名+标的id」，本修复使其在实现上真正成立)_

## Impact

- 代码：`src/apps/crypto/web/src/pages/summary/SummaryListPage.tsx`（import `getSymbolName`、行数据 `name` 字段改用 `getSymbolName(rt.symbol)`）。
- 依赖：复用既有 `src/apps/crypto/web/src/data/symbol-map.ts` 的 `getSymbolName`（ledger 页已用）。
- 风险：低。纯展示数据来源修正。
