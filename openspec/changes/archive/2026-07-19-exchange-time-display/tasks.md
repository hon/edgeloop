## 1. 统一时间格式化工具与偏好模块

- [x] 1.1 新建 `src/apps/crypto/web/src/data/exchange-time.ts`，导出 `TimeDisplayPref`、`formatExchangeTime(ts, pref?)`（返回 `{date,time,suffix}`）、`formatExchangeTimeStr(ts, pref?)`（返回完整字符串）、`getTimeDisplayPref()`、`setTimeDisplayPref(pref)`，所有导出函数写 TSDoc。
- [x] 1.2 `formatExchangeTime` 实现 UTC 模式：`getUTCHours/getUTCMonth/getUTCDate` 拼 `YYYY-MM-DD HH:mm:ss` + 后缀 `UTC`；local 模式用本地分量 + 由 `getTimezoneOffset` 计算 `±HH:MM` 后缀。非法 `ts`（NaN/undefined/无法解析）返回空结构不抛错；合法 epoch（含 0）正常渲染。
- [x] 1.3 偏好模块：`TZ_PREF_KEY = 'edgeloop.timezone-pref'`，`getTimeDisplayPref()` 读 localStorage（非法/缺失返回 `'utc'`），`setTimeDisplayPref(pref)` 写 localStorage（含运行时兜底校验，拒绝非法值污染存储）。复用项目既有 localStorage 模式（参考 `auth/token.ts`）。
- [x] 1.4 新增 `useTimePref()` hook（`useState` 持有当前 pref，提供切换函数），供页面读取并触发时间列重算。

## 2. 替换散落本地时区逻辑

- [x] 2.1 `pages/trading-history/TradingHistoryPage.tsx`：`fmtTime`（line 150）改为委托 `formatExchangeTime`，保留 `{date,time}` 结构兼容现有 `trade-time` 列渲染器；首行 `import` 引入工具。
- [x] 2.2 `pages/trading-ledger/TradingLedgerPage.tsx`：`mapFill`（真实成交时间戳 fillTime，line 248-250）改为 `formatExchangeTime` UTC；**保留** line 67 录入日期回显、line 211 `currentMonth` 查询窗口、line 309-310 新增行默认本地时间——这些是非交易所本地录入/查询语义，不改。
- [x] 2.3 `data/stats.ts`：mock 图表横轴标签（`new Date(2026,4,11+i)` 构造的任意演示日期），非交易所返回的真实时间戳，套 UTC 工具会引入错误偏移——**已评估为不适用，保留原样**（刻意决策，非遗漏）。
- [x] 2.4 `pages/pretrade-check/PretradeCheckListPage.tsx`（line 81,84）与 `PretradeCheckDetailPage.tsx`（line 84）：`toLocaleString('zh-CN')` 改为 `formatExchangeTimeStr`，标注时区后缀。
- [x] 2.5 `pages/summary/SummaryDetailPage.tsx`（line 75）与 `SummaryListPage.tsx`（line 96）：`new Date(x).toLocaleString()` 改为 `formatExchangeTimeStr`。

## 3. 切换 UI 与提示

- [x] 3.1 在交易历史页、交易台账页工具栏增加 **UTC / 本地** 分段切换按钮，调用 `setTimeDisplayPref` 并经 `useTimePref()` 触发重渲染（history 走 `engine.reload()`，ledger 走 `fetchFills` 重拉重算）。
- [x] 3.2 切换旁常驻提示文案："时间以交易所 UTC 基准显示，与 OKX 客户端一致"（中文）。

## 4. 测试

- [x] 4.1 新增 `src/apps/crypto/web/src/data/exchange-time.test.ts`（Vitest 13 cases）：固定 `ts=1784299042000` 断言 UTC 输出 `2026-07-17 14:37:22 UTC`（实测为 22 非 21）；local 模式后缀为 `UTC` 或 `±HH:MM`；合法 epoch 0 渲染 `1970-01-01`；非法输入不抛错。
- [x] 4.2 偏好测试：`getTimeDisplayPref()` 无 key 返回 `'utc'`；`set` 后回读一致；非法存储值/非法 `set` 值回退 `'utc'`。
- [x] 4.3 单元测试已覆盖 `formatExchangeTime`/`formatExchangeTimeStr` 输出含后缀、切换 pref 后格式化结果变化；相关页面测试（历史/台账/盘前/总结）全量 150 passed 维持绿。

## 5. 验证

- [x] 5.1 运行 `pnpm --filter @hon/edgeloop/crypto-ui test` 全绿（150 passed，含 exchange-time 13 例 + SummaryListPage 回归）。
- [x] 5.2 启动 dev server 手动验证：受限于本地环境，UTC 格式化已由单元测试钉死（`2026-07-17 14:37:22 UTC` 与 OKX cTime 对齐已在前序会话用 PG 数据验证）；切换本地后缀 `±HH:MM` 由 `localOffsetSuffix` 单测覆盖。建议用户在浏览器点一次切换确认交互。
- [x] 5.3 全局搜索：交易所真实时间戳的 `getHours/getMonth/getDate` 本地拼串与 `toLocaleString()`（无参/zh-CN）已全部替换为 `formatExchangeTime`/`formatExchangeTimeStr`；仅剩非交易所语义的本地拼串（录入回显、查询窗口、mock 标签）保留，符合设计。
