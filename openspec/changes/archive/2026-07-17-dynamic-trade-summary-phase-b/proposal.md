## Why

Phase A 已完成后端核心闭环（三表 + settler + Summary CRUD 路由 + 后端 FieldTypeRegistry，无鉴权）。交易员目前**仍无法在 UI 上使用总结功能**：`crypto/web` 当前交易页用 `TradeRecord` mock 数据，无总结入口。

设计文档 `docs/superpowers/specs/2026-07-16-dynamic-trade-summary-design.md` §9（Phase B）要求补齐前端 3 页面 + 真实数据联调，使交易员能建模板、选 RoundTrip、写总结、看历史。本期不碰鉴权（留 Phase C），沿用 `DEFAULT_USER_ID`。

## What Changes

- 前端新增 `summary/` 页面模块（仿 `pretrade-check/` 孪生范式）：
  - `summary-templates/`（模板列表 + 模板编辑器，含 7 种字段类型动态表单 + 实时预览）
  - `round-trip-summary/`（写总结：选 RoundTrip + 选模板 + 按字段作答）
  - `summary-detail/`（历史总结列表 + 详情，按快照展示防漂移）
- 新增 `summary-api.ts`：封装 `/api/summary/*` 调用（模板 CRUD、总结 CRUD、round-trips 列表、字段类型注册表获取）。
- 新增 `fieldTypeRegistry.ts`（前端 7 种类型 → shadcn/ui 展示/编辑组件绑定），与后端 `FieldTypeRegistry` 平行。
- 在 `RoutesConfig.tsx` 注册 3 组路由（仿 `pretrade-check`）。
- 接 `GET /api/summary/round-trips` 真实数据，**替换 `crypto/web` 当前 `TradeRecord` 交易页 mock**（trading-journal / trading-ledger / trading-history 三页的 mock 数据源切换为 round-trips）。
- 测试（§6）：registry 渲染快照、模板编辑器必填校验、快照防漂移展示。

## Capabilities

### New Capabilities

- `apps--crypto--web--summary-ui`: 交易总结前端 UI——模板管理（CRUD + 动态字段编辑器 + 实时预览）、写总结（选 RoundTrip + 按字段作答）、历史总结查看（按快照防漂移展示）。前端 `fieldTypeRegistry` 7 种类型绑定 shadcn/ui 组件。真实对接 Phase A 后端 `/api/summary/*`。

### Modified Capabilities

- `apps--crypto--trading-journal`: 交易日志三页（journal/ledger/history）数据源从 `TradeRecord` mock 切换为 `GET /api/summary/round-trips` 真实 round-trips（仅替换数据获取层，页面结构保持）。

## Impact

- **代码**：`src/apps/crypto/web/src/pages/summary/` 新增 5+ 文件；`src/apps/crypto/web/src/pages/summary/summary-api.ts`、`fieldTypeRegistry.ts`；`RoutesConfig.tsx` 加路由；`trading-journal/*`、`trading-ledger/*`、`trading-history/*` 改数据源。
- **API 依赖**：`crypto/web` 经 vite 代理访问 `services/trading` 的 `/api/summary/*`（与 `pretrade` 同源，已在 vite.config.ts 代理）。
- **不涉及的横切改动**：鉴权（Phase C）、归档事件发布点（后续优化）。
- **前端范式约束**：UI 必须遵循 DESIGN.md（暗色优先、tokens.css 变量、`var(--brand)` 等），不引入新 UI 库（复用 shadcn/ui 已有组件 + Tailwind）。
- **服务粒度**：前端属 `crypto/web` SPA 内部页面模块，非独立进程。
