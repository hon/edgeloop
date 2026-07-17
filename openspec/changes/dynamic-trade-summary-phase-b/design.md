## Context

Phase A 后端闭环已合入 main：`services/trading` 提供 `/api/summary/*`（模板 CRUD / 总结 CRUD / round-trips 列表），`RoundTripSettler` 定时轮询 `trade_fills` 结算 `closed` RoundTrip，后端 `FieldTypeRegistry` 7 种类型校验。前端 `crypto/web` 当前仅有 `pretrade-check` 孪生范式，交易日志三页用 `TradeRecord` mock。

本期（Phase B）目标：交易员在 UI 上可用总结功能——建模板、选 RoundTrip、写总结、看历史；并将交易日志三页 mock 替换为真实 round-trips。

现有上下文：
- `pretrade-check/` 是 Summary 的孪生：列表页 + 模板编辑器 + 表单页 + 详情页，统一用 `var(--brand)`/`var(--surface)`/`var(--border)`/`var(--muted)`/`var(--foreground)`/`var(--bg)` + oklch 语义色，必填校验、answers Map 管理、`fetch` 封装（BASE + try/catch + 错误 throw）。
- `DESIGN.md`（项目根）是前端 P0 设计系统：暗色优先、品牌色 `#7c5cff`（即 `oklch(0.55_0.25_280)`）、间距 4px 网格、卡片 8px 圆角、涨绿跌红语义色。所有 UI 必须用 tokens.css 变量，禁止硬编码色值。
- 设计文档 §4 指定：前端字段类型注册表 `fieldTypeRegistry.ts` 每种类型绑定展示/编辑组件（shadcn/ui），与后端 `FieldTypeRegistry` 平行。
- `TradeRecord` 定义在 `src/apps/crypto/web/src/data/types.ts:8`，7 个 caller（trades.ts / TradingLedgerPage / TradingHistoryPage 等），mock 数据在 `data/trades.ts`。

## Goals / Non-Goals

**Goals:**
- 前端 3 页面（模板列表+编辑器 / 写总结 / 历史详情）可走通完整流程。
- 前端 `fieldTypeRegistry.ts` 7 种类型绑定 shadcn/ui 组件 + 模板编辑器实时预览。
- 交易日志三页接真实 `GET /api/summary/round-trips`，替换 `TradeRecord` mock。
- 历史总结按 `template_snapshot` 展示（防漂移），与后端 D5 一致。

**Non-Goals:**
- 不实现鉴权（沿用 DEFAULT_USER_ID，越权 403 留 Phase C）。
- 不新增 UI 组件库（复用 shadcn/ui 现有 + Tailwind）。
- 不做复盘统计聚合 / 字段类型自定义扩展（YAGNI，设计文档 §8）。
- 不改动后端（Phase A 已封板）。

## Decisions

### D1. 前端页面结构仿 `pretrade-check` 孪生

新建 `src/apps/crypto/web/src/pages/summary/`，文件组织对齐 `pretrade-check/`：
- `summary-api.ts` — 封装 `/api/summary/*` 调用（同源 BASE = `/api/summary`）
- `fieldTypeRegistry.ts` — 7 种类型 → shadcn/ui 组件映射（前端平行注册表）
- `SummaryTemplateListPage.tsx` — 模板列表
- `SummaryTemplateEditorPage.tsx` — 模板编辑器（动态字段增删 + 实时预览）
- `RoundTripSummaryFormPage.tsx` — 写总结（选 RoundTrip + 选模板 + 按字段作答）
- `SummaryListPage.tsx` — 历史总结列表
- `SummaryDetailPage.tsx` — 总结详情（按快照展示）
- `*.test.tsx` — 测试

路由注册仿 `pretrade-check` 加到 `RoutesConfig.tsx`：
```
/summary/templates
/summary/templates/create
/summary/templates/:id/edit
/summary/write            (写总结，可选 ?roundTripId=)
/summary                  (历史列表)
/summary/:id              (详情)
```

### D2. 前端 `fieldTypeRegistry.ts`（7 种类型 → 组件绑定）

与后端 `FieldTypeRegistry` 平行，但绑定**展示/编辑 React 组件**而非校验函数（校验仍走后端，前端仅做 UX 层必填提示）。映射：

| type | 编辑组件 | 展示组件 |
|------|---------|---------|
| `text` | `<Input>` | 文本 |
| `number` | `<Input type=number>` | 数字 |
| `score` | 0-100 滑块/数字输入 | 分数徽章 |
| `select` | `<Select>` (shadcn) | 选项 label |
| `multi-select` | `<Select multiple>` | 多标签 |
| `tags` | 标签输入（逗号分隔） | 标签组 |
| `date` | `<Input type=date>` | 日期 |

注册表导出 `getFieldEditor(type)` / `getFieldViewer(type)` / `FIELD_TYPES`（供模板编辑器下拉选择类型）。新增第 8 种 = 加一条映射，不动主流程（开闭原则）。

### D3. 模板编辑器实时预览

`SummaryTemplateEditorPage` 维护 `fields: FieldDef[]` 状态（仿 `pretrade` 的 `items`）。每加/改/删一个字段，右侧实时渲染该字段的**编辑组件预览**（调用 `getFieldEditor`）。必填项在前端提交时校验（与后端 400 双保险），缺失则禁用提交并提示。

### D4. 写总结页（RoundTripSummaryFormPage）

流程：
1. 加载 `GET /api/summary/round-trips`（真实 closed RoundTrip 列表），下拉选 RoundTrip（显示 symbol + 方向 + 盈亏 + 退出时间）。
2. 加载 `GET /api/summary/templates`，下拉选模板。
3. 选模板后拉 `GET /api/summary/templates/:id` 取 `fields`，按 `getFieldEditor` 渲染作答区。
4. 提交 `POST /api/summary`（answers 按 field.id 索引），后端校验 + 快照。
5. 已有总结（同一 round_trip_id）走 upsert，编辑模式预填 answers。

### D5. 历史详情按快照防漂移

`SummaryDetailPage` 展示时优先用 `template_snapshot.fields`（后端已存），不依赖当前模板定义，确保历史总结展示与写作时一致（对齐后端 D5）。无快照时回退当前模板（兼容老数据）。

### D6. 交易日志三页 mock 替换

`TradingJournalPage` / `TradingLedgerPage` / `TradingHistoryPage` 当前从 `data/trades.ts` 的 `TradeRecord` mock 读取。改为：
- 新增 `fetchRoundTrips()`（在 `summary-api.ts` 或 `data/trades.ts` 封装），调用 `GET /api/summary/round-trips`。
- 三页数据获取层替换为 `fetchRoundTrips()`，`TradeRecord` 类型映射为 round-trips 字段（symbol/exchange/side/net_pnl/entry_time/exit_time）。
- 保留 `TradeRecord` 类型定义（避免大范围改动），但 caller 改用 round-trips；若 caller 引用字段名不同，做一层 adapter 映射（不删 `TradeRecord`，仅减少使用面）。
- ponytail: 不重写三页 UI，仅换数据源 + 必要字段映射。

### D7. DESIGN.md 合规

所有新增 UI 严格使用 tokens.css 变量（`var(--brand)` 等），语义色用 oklch（涨 `oklch(0.50_0.20_150)` / 跌 `oklch(0.55_0.23_25)` / 品牌 `oklch(0.55_0.25_280)`），间距遵循 4px 网格，卡片 8px 圆角。code-reviewer 维度 8 专项检查。

## Risks / Trade-offs

- **[Risk] 真实 round-trips 数据为空**：settler 依赖 `trade_fills` 归档，本地无 OKX 数据时列表空。**→ Mitigation**：`fetchRoundTrips()` 失败时回退空列表 + 友好空态提示（不回退 mock，避免误导）；写总结页显示"暂无已结算交易"。
- **[Risk] 前端字段类型与后端不一致**：**→ Mitigation**：`fieldTypeRegistry.ts` 的 7 种类型与后端 `field-type-registry.ts` 严格对齐（同名单测心智模型），后端校验为权威。
- **[Risk] 模板编辑器实时预览与真实作答不一致**：**→ Mitigation**：预览与作答共用 `getFieldEditor` 同一组件，保证所见即所答。
- **[Risk] TradeRecord 替换波及面广**：7 个 caller。**→ Mitigation**：仅改三页数据源 + adapter 映射，保留类型定义，缩小改动面。

## Migration Plan

- 纯前端变更，无 DB 迁移（后端 Phase A 已建表）。
- 部署：随 `crypto/web` 构建发布；需 `services/trading` 运行且 settler 已结算出 round-trips 才有数据。
- 回滚：Git revert 前端变更；后端表留空无副作用。

## Open Questions

- 无（Phase B 范围设计文档 §9 已定稿）。
