## Context

EdgeLoop 的数据管理网格场景（交易日志、复盘、Checklist 等）当前无统一抽象。相关架构设计已沉淀在 `openspec/specs/global/grid-engine-architecture.md` v2.2。本 change 覆盖该文档 Phase 1 的范围。

TanStack Table v8 选型依据：纯 headless（不绑定 DOM 渲染）、TypeScript 一等支持、活跃维护（70K+ GitHub stars）、社区生态成熟。

## Goals / Non-Goals

**Goals:**
- 建立 `@hon/edgeloop/grid-engine` 独立 workspace 包骨架
- 实现完整核心类型体系（编译时可通过 `import type` 全部引用）
- 实现 ColumnType Registry（函数式注册），对齐项目现有 Registry 模式
- 实现 TanStackAdapter（`ColumnSchema[]` → `ColumnDef[]`）
- 实现 `createGridEngine()` 工厂 + `useGridEngine` React Hook
- 内建 9 种常用列类型（text/number/price/date/select/checkbox/rating/tag/link）
- 所有导出符号含 TSDoc 注释

**Non-Goals:**
- 不实现任何 View 组件（TableView/BoardView 等 — Phase 3+）
- 不实现编辑模式 / CellEditor 系统 — Phase 4
- 不实现乐观更新 / 错误回滚 — Phase 6
- 不实现 A11y 键盘导航 / ARIA 标注 — Phase 4
- 不引入 orchestrator API 真实调用 — 接口预留，Mock 测试

## Decisions

### D1: 包结构 — 单 workspace 包，不分子包

**选**: `src/shared/grid-engine/` 作为一个独立 workspace package，内部仅按模块划分子目录（`src/types/`、`src/registry/`、`src/engine/`、`src/adapter/`、`src/hooks/`）。

**不选**: 分子包（`grid-engine-core`、`grid-engine-react` 等）。Phase 1 规模远未到需要分子包的阶段。等规模增长后可按需拆分。

### D2: Registry 实现模式 — 模块级闭包 `Map`，非 Class

**选**: 函数式 API（`registerColumnType` / `getColumnType` / `getRegisteredTypes` / `isColumnTypeRegistered`），内部使用模块级 `Map<string, ColumnTypeDefinition>`。与 `strategy-signal` 中的 `IndicatorRegistry`（`registerIndicator` + 模块级 `Map`）一致。

**不选**: Class-based `ColumnTypeRegistry`。项目中现有 Registry 全部是函数式 + 模块闭包模式，维护一致性优先。

### D3: GridEngine 状态管理 — 内部 `useReducer`，暴露 command 接口

**选**: `createGridEngine()` 返回一个 plain object（非 Class），内部使用 React state（`useReducer`）管理 rows。`GridEngine` 接口为 command 方法集（`addRow` / `updateRow` / `deleteRow` / `setView` / `sort` / `filter`）。

**不选**: Class-based `GridEngine`。plain object + `useReducer` 与 React 渲染周期天然对齐，且无需处理 Class 实例与 Hooks 规则的兼容问题。

### D4: Adapter 职责边界 — 单向转换，不持有状态

**选**: `createTanStackColumns()` 为纯函数，输入 `ColumnSchema[]` + `ColumnHelper<TData>`，输出 `ColumnDef<TData>[]`。每次 Schema 变更时重新调用。

**不选**: Adapter 持有内部缓存。ColumnSchema 变更频率极低（通常是初始化时设置一次），缓存收益可忽略，但引入状态一致性风险。

### D5: 内建列类型注册时机 — import side-effect

**选择**: 在 `src/registry/default-types.ts` 中 `import` 时自动注册所有内建类型到 Registry。项目现有 Registry 模式均使用 import side-effect 初始化（如 `registerIndicator` 在 `indicators/index.ts` 中自动执行），保持一致。

### D6: 测试策略 — Vitest + React Testing Library

**选**: `vitest` + `@testing-library/react`。与 `shared/ui` 的测试工具链一致。测试覆盖：Registry 注册/查询/重复注册、Adapter 输出类型正确性、Engine 状态变更、Hook 生命周期。

## Risks / Trade-offs

- **[R] Registry 全局可变状态** — 模块级 `Map` 在多测试间共享。→ 每个 `describe` 块 `beforeEach` 清空 Registry / 使用 `vi.resetModules()`。
- **[R] `useGridEngine` 的数据获取时机** — 组件挂载后 `dataFetcher` 异步执行，children 可能在数据就绪前渲染。→ Engine 内置 `status: GridStatus` discriminated union，Hook 露出 `status`，业务代码必须 switch 四种状态（loading / error / empty / ready）。
- **[R] TanStack Table v8 大版本升级** — 若 v9 API 不兼容。→ Adapter 是唯一的转换点，升级仅影响 Adapter，不影响业务代码和 Schema 定义。
- **[R] `GridEngine` 接口扩展** — Phase 1 的接口是 MVP。→ 接口设计遵循「宽进严出」：公共 API 是函数签名契约，内部实现可随时替换。
