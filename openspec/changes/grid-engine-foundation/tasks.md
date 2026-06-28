# 实施任务：Grid Engine Foundation (Phase 1)

> 架构文档: `openspec/specs/global/grid-engine-architecture.md` v2.2
> 覆盖 Phase 1：核心类型 + ColumnType Registry + TanStack Adapter + 引擎实例 + React Hook

## 1. 包骨架搭建

- [x] 1.1 创建 `src/shared/grid-engine/` 目录结构（`src/`、`test/`、`package.json`、`tsconfig.json`、`vitest.config.ts`）
- [x] 1.2 `package.json` — `@hon/edgeloop/grid-engine`，React 19 peer deps，`@tanstack/react-table` ^8.x runtime dep，vitest + testing-library dev deps
- [x] 1.3 `tsconfig.json` 继承 `../../../tsconfig.json`，`"jsx": "react-jsx"`，rootDir `src/`
- [x] 1.4 `vitest.config.ts` — jsdom 环境，`setupFiles: ['./test/setup.ts']`
- [x] 1.5 `pnpm install` 安装依赖，验证包被 workspace 识别

## 2. 核心类型

- [x] 2.1 `src/types.ts` — 定义 `ColumnTypeName`、`ColumnSchema`、`SortRule`、`FilterRule`、`FilterOperator`、`GroupRule`、`ViewType`、`ViewSchema`、`GridSchema<TData>`
- [x] 2.2 `src/types.ts` — 定义 `GridStatus` discriminated union（loading / error / empty / ready）
- [x] 2.3 `src/types.ts` — 定义 `ValidatorConfig`、`ValidationResult`、`ValidationError`
- [x] 2.4 `src/types.ts` — 定义 `CellRenderer`、`CellEditor`、`CellFormatter`、`CellSorter`、`CellFilterMatcher`、`ColumnTypeDefinition`
- [x] 2.5 `src/types.ts` — 定义 `GridEngineOptions<TData>`（dataFetcher / dataMutator / primaryKey / optimistic）
- [x] 2.6 `src/types.ts` — 定义 `GridEngine<TData>` 接口（getRows / addRow / updateRow / deleteRow / addColumn / moveColumn / hideColumn / showColumn / setView / getCurrentView / updateCurrentView / sort / filter / group / status / reload / subscribe）

## 3. ColumnType Registry

- [x] 3.1 `src/registry/types.ts` — 从 architecture doc §7.2 重导出 Registry 相关类型
- [x] 3.2 `src/registry/ColumnTypeRegistry.ts` — 模块级 `Map<string, ColumnTypeDefinition>`，实现 `registerColumnType` / `getColumnType` / `getRegisteredTypes` / `isColumnTypeRegistered`
- [x] 3.3 `registerColumnType` 重复注册抛 `Error`

## 4. 内建列类型

- [x] 4.1 `src/registry/default-types.ts` — 注册 9 种内建类型（text/number/price/date/select/checkbox/rating/tag/link），每种包含 renderer / editor（noop） / formatter / sorter
- [x] 4.2 `src/registry/index.ts` — 桶导出：先 import `default-types`（触发自动注册），再导出 Registry API

## 5. TanStack Adapter

- [x] 5.1 `src/adapter/TanStackAdapter.ts` — `createTanStackColumns<TData>(columns, columnHelper): ColumnDef[]` 纯函数
- [x] 5.2 未注册列类型回退 `String(value)` + `'alphanumeric'` sorting，不抛错
- [x] 5.3 函数标记 `@internal` TSDoc，不鼓励业务层直接调用

## 6. Grid Engine 实例

- [x] 6.1 `src/engine/GridEngine.ts` — `createGridEngine<TData>(schema, options): GridEngine<TData>` 工厂函数
- [x] 6.2 内部数据管理：rows 数组、当前视图索引、排序/过滤规则、订阅者列表
- [x] 6.3 `getRows()` — 返回当前视图过滤/排序后的行
- [x] 6.4 `addRow` / `updateRow` / `deleteRow` — 本地操作；若配置 `dataMutator`，先调 API 再更新本地
- [x] 6.5 `setView` / `getCurrentView` / `updateCurrentView` — 视图切换+更新
- [x] 6.6 `sort` / `filter` / `group` — 更新内部排序/过滤规则，重新计算 `getRows()`
- [x] 6.7 `addColumn` / `moveColumn` / `hideColumn` / `showColumn` — 列操作
- [x] 6.8 `status` getter — 返回当前 `GridStatus`（discriminated union，非 isLoading/loadError）
- [x] 6.9 `reload()` — 重新调用 `dataFetcher`，状态流转 loading → ready/error
- [x] 6.10 `subscribe()` — 注册/取消订阅 listener，数据变更时通知所有订阅者

## 7. React Hooks

- [x] 7.1 `src/hooks/useGridEngine.ts` — `useGridEngine<TData>(schema, options): UseGridEngineResult<TData>`
- [x] 7.2 Hook 内调用 `createGridEngine`，挂载时执行 `dataFetcher`，管理 `GridStatus`
- [x] 7.3 `useEffect` 清理：组件卸载时取消引擎订阅
- [x] 7.4 `src/hooks/useGridView.ts` — `useGridView<TData>(engine): UseGridViewResult`，暴露 currentView / setView / setSort / setFilter / toggleColumn

## 8. 桶导出

- [x] 8.1 `src/index.ts` — 统一导出所有公共 API：types / Registry / Adapter（@internal 不导出）/ Engine / Hooks / GridStatus
- [x] 8.2 验证 `import { createGridEngine, useGridEngine, registerColumnType, GridStatus, type GridSchema } from '@hon/edgeloop/grid-engine'` 编译通过

## 9. 测试

- [x] 9.1 `test/setup.ts` — 测试环境初始化（vi.resetModules 等）
- [x] 9.2 `test/registry/ColumnTypeRegistry.test.ts` — 注册/查询/重复注册抛错/未注册返回 undefined
- [x] 9.3 `test/registry/default-types.test.ts` — 包 import 后 9 种类型均已注册
- [x] 9.4 `test/adapter/TanStackAdapter.test.ts` — 正常转换 / 未注册类型回退 / 空数组返回 `[]`
- [x] 9.5 `test/engine/GridEngine.test.ts` — 创建/CRUD/视图切换/排序/过滤/状态流转/reload/subscribe
- [x] 9.6 `test/hooks/useGridEngine.test.ts` — 挂载加载/成功/失败/空数据/卸载清理

## 10. 验证

- [x] 10.1 `pnpm typecheck` 零错误
- [x] 10.2 `pnpm test` 全量通过
- [x] 10.3 `pnpm --filter @hon/edgeloop/grid-engine test` 通过 (33/33)
- [x] 10.4 检查所有导出符号含 TSDoc

---

## 自检清单

- [x] spec coverage — 5 个 spec 文件的所有 `#### Scenario:` 在任务中有对应实现
- [x] placeholder scan — 无 `// TODO` 或 stub 残留
- [x] type consistency — `GridStatus` discriminated union 在 Engine 和 Hook 中一致使用
- [x] import boundary — Grid Engine 不 import `market-interface` / `data-storage` / PG 连接
- [x] registry pattern — `registerXxx()` / `getXxx()` / module 级 `Map` 与项目现有 Registry 一致
