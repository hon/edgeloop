## Context

当前 `src/apps/crypto/web/src/` 下多个页面各自用本地时区格式化交易时间：
- `TradingHistoryPage.tsx` 的 `fmtTime` 用 `new Date(ts).getHours()/getMonth()/getDate()`
- `TradingLedgerPage.tsx`、`data/stats.ts` 同样用 `getHours()/getMonth()` 拼字符串
- `pretrade-check`、`summary` 用 `toLocaleString()`（隐式本地时区）

这些时间值本质是 OKX 返回的 UTC 毫秒，经 PG `TIMESTAMPTZ` 存储后由归档 SQL 以 `extract(epoch)*1000` 还原为 UTC 毫秒返回前端。前端再用本地时区渲染，导致与 OKX 客户端（UTC）差 8 小时，开仓/平仓对不上、复盘错乱。

OKX 不提供用户时区设置的 API（已调研 `GET /api/v5/account/config` 返回不含时区，订单时间恒为 UTC 毫秒）。因此"与交易商一致"在技术上等价于"默认 UTC 展示"。

## Goals / Non-Goals

**Goals:**
- 统一所有交易相关页面的时间显示为**单一可配置基准**（UTC 默认）。
- 默认以 UTC 渲染并显式标注 `UTC` 后缀，使页面时间与 OKX 客户端逐秒对齐。
- 提供 UTC / 本地 切换，偏好持久化到 localStorage，默认 `utc`。
- 抽离统一工具，消除各页面重复的本地时区逻辑。

**Non-Goals:**
- 不改存储层、归档 SQL、后端服务（已正确存/返 UTC 毫秒）。
- 不新增后端用户表字段（偏好纯前端 localStorage）。
- 不实现"跟随 OKX 用户自定义时区"——OKX 无此接口，且 API 时间恒为 UTC。
- 不改动 admin web（同步日志时间）本轮范围，留待后续独立 change。

## Decisions

### D1：统一工具 `formatExchangeTime`
新增 `src/apps/crypto/web/src/data/exchange-time.ts`：
- `type TimeDisplayPref = 'utc' | 'local'`
- `formatExchangeTime(ts: number | string, pref?: TimeDisplayPref): { date: string; time: string; suffix: string }`
  - `utc`（默认）：用 `new Date(Number(ts))` 取 UTC 分量（`getUTCHours/ getUTCMonth/ getUTCDate`），输出 `YYYY-MM-DD HH:mm:ss` + 后缀 `UTC`。
  - `local`：用本地分量，后缀为 `±HH:MM`（由 `getTimezoneOffset` 计算，如 `+08:00`）。
- 同时提供便捷字符串版 `formatExchangeTimeStr(ts, pref)` 返回 `YYYY-MM-DD HH:mm:ss UTC` 形式，供非表格场景（提示文案、详情页）直接渲染。
- 全部导出函数写 TSDoc。

### D2：偏好模块（localStorage）
同文件内：
- `const TZ_PREF_KEY = 'edgeloop.timezone-pref'`
- `getTimeDisplayPref(): TimeDisplayPref` —— 读 localStorage，非法/缺失返回 `'utc'`（默认）。
- `setTimeDisplayPref(pref: TimeDisplayPref): void` —— 写 localStorage。
- 复用项目既有 localStorage 模式（参考 `auth/token.ts`），不引入新依赖。

### D3：切换 UI 与提示
- 在交易日志相关页面（交易历史、交易台账）工具栏增加 **UTC / 本地** 分段切换按钮，调用 `setTimeDisplayPref` 并触发重渲染。
- 切换旁显示常驻提示文案："时间以交易所 UTC 基准显示，与 OKX 客户端一致"。
- 由于各页面数据经 React state 持有，切换偏好后需让时间列重算——采用轻量方案：偏好存于模块级变量 + 一个简单的 `useTimePref()` hook（`useState` + 在切换时 `setState`），各页面通过 hook 读取当前 pref 传入 `formatExchangeTime`。

### D4：替换散落逻辑
按 proposal 列出的 7 个文件，将本地时区格式化替换为 `formatExchangeTime` / `formatExchangeTimeStr`：
- `TradingHistoryPage.tsx`：`fmtTime` 改为委托 `formatExchangeTime`（保留 `{date,time}` 返回结构以兼容现有 `trade-time` 列渲染器）。
- `TradingLedgerPage.tsx`、`data/stats.ts`：日期/时间拼串改为统一工具。
- `pretrade-check`、`summary`：`toLocaleString()` 改为 `formatExchangeTimeStr`，后缀标注时区。

## Risks / Trade-offs

- **用户习惯冲击**：默认 UTC 后，中国用户看到的交易时间会比"北京时间"早 8 小时。已通过默认 UTC + 显式后缀 + 可切换本地 + 提示文案缓解；这是为与交易所对齐的主动取舍。
- **多页面重渲染一致性**：偏好切换需各页面感知。采用 `useTimePref()` hook 局部 state，成本低；若后续发现跨页不同步，可升级为轻量 context（本轮不引入，避免过度设计）。
- **历史缓存**：localStorage 默认 `utc`，老用户（无该 key）首次进入即 UTC，无需迁移。
- **测试**：`exchange-time.test.ts` 用固定 `ts`（如 `1784299042000`）断言 UTC 输出 `2026-07-17 14:37:21 UTC`，及本地模式后缀格式，避免依赖运行环境时区不确定性（本地断言用 `getTimezoneOffset` 反推期望值）。
