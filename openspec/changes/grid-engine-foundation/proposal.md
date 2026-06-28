## Why

EdgeLoop 的数据管理场景（交易日志、交易复盘、Checklist、Knowledge Base 等）缺乏统一的 Grid 抽象层。当前若直接使用 TanStack Table，业务代码与 UI 引擎深度耦合——换引擎等于全量重写、新增列类型每次手写 render cell、多视图（Table/Board/Calendar）需从零搭建。Grid Engine 在 TanStack Table v8 之上提供自有 Schema/Registry/Adapter 层，实现业务层声明列意图、引擎负责渲染的分离。

## What Changes

- **新建** `src/shared/grid-engine/` 独立 workspace 包（`@hon/edgeloop/grid-engine`），与 `shared/ui` 并列
- **新建** 核心类型体系：`GridSchema`、`ColumnSchema`、`ViewSchema`、`GridStatus`、`ColumnTypeDefinition` 等
- **新建** ColumnType Registry — 注册-查询-扩展模式，对齐项目现有 Registry 体系
- **新建** 内建列类型 9 种：`text`、`number`、`price`、`date`、`select`、`checkbox`、`rating`、`tag`、`link`
- **新建** TanStack Adapter — `ColumnSchema[]` → `ColumnDef[]` 转换，换引擎只换 Adapter
- **新建** `GridEngine` 实例 — `createGridEngine()` 工厂，含数据 CRUD、列/视图管理、事件订阅
- **新建** React Hook `useGridEngine` — 绑定 Grid Engine 到 React 组件生命周期

> 此变更仅覆盖 [grid-engine-architecture.md](../openspec/specs/global/grid-engine-architecture.md) 的 Phase 1（核心类型 + Registry + Adapter + 引擎实例 + Hook）。Phase 2+（TableView、编辑模式、多 View、乐观更新）在后续 change 中实现。

## Capabilities

### New Capabilities

- `shared--grid-engine--core-types`: GridSchema、ColumnSchema、ViewSchema、GridStatus、ColumnTypeDefinition 等核心类型定义，无运行时依赖
- `shared--grid-engine--registry`: ColumnTypeRegistry 注册中心，注册/查询列类型定义（Renderer/Editor/Formatter/Validator/Sorter/FilterMatcher）
- `shared--grid-engine--adapter`: TanStackAdapter — ColumnSchema[] → ColumnDef[] 转换器，含类型安全的 accessor 映射
- `shared--grid-engine--engine`: GridEngine 实例 — createGridEngine() 工厂、数据 CRUD、列/视图管理、排序/过滤/分组、事件订阅
- `shared--grid-engine--hooks`: useGridEngine React Hook — 绑定 Grid Engine 到 React 组件，管理加载/错误/空状态

### Modified Capabilities

<!-- 不涉及现有 capability 的需求变更 -->

## Impact

- **新文件**: `src/shared/grid-engine/` 约 25 个源文件（types、registry、adapter、engine、hooks、default-types、utils）
- **工作区配置**: `pnpm-workspace.yaml` 添加 `src/shared/grid-engine`（目录名）; 新建 `package.json`、`tsconfig.json`、`vitest.config.ts`
- **依赖新增**: `@tanstack/react-table` ^8.x（唯一新运行时依赖）、`react` ^18.x（peer）
- **不影响的目录**: `src/strategy-signal/`、`src/market-interface/`、`src/data-storage/`、`src/apps/`（Grid Engine 不直连 PG，通过 orchestrator API）
- **文档**: 架构文档 `grid-engine-architecture.md` v2.2 已就绪
