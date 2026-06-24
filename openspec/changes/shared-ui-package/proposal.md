## Why

三个前端应用（admin、dashboard、crypto）之间存在大量重复代码：`useApiCall` hook 在三处完全一致，`MarketSelector`、`RulePicker`、`ScanButton`、`ScanResult` 等组件在 dashboard 和 crypto 之间几乎完全重复，`withRetry` 工具函数也在多处独立维护。每次修改都需要同步三份，既低效又容易产生差异。需要一个共享 UI 包来消除重复，统一维护入口。

## What Changes

- 新增 `src/shared/ui/` 目录，创建 `@hon/edgeloop/shared-ui` workspace 包
- 从 dashboard 和 crypto 提取以下组件到共享包：
  - `hooks/useApiCall` — 通用 API 调用状态管理（loading / error / retry 状态机）
  - `utils/withRetry` — 前端通用重试工具（指数退避）
  - `components/MarketSelector` — 数据源/交易所选择器
  - `components/RulePicker` — 规则选择器
  - `components/ScanButton` — 扫描触发按钮（含自动重试状态指示）
  - `components/ScanResult` — 扫描结果展示面板
- 三个 app 的 `package.json` 添加 `@hon/edgeloop/shared-ui: workspace:*` 依赖
- 各 app 删除本地重复实现，改为从 `@hon/edgeloop/shared-ui` 导入
- 保留各 app 特有的业务组件和样式（dashboard/crypto 保留各自 CSS，admin 保留 inline styles）

## Capabilities

### New Capabilities
- `shared--ui-kit`: 前端共享 UI 组件库，包含通用 hooks、工具函数和扫描器业务组件。为三个 app 提供统一导入入口。

### Modified Capabilities

（无现有 spec 变更 — 这是新增基础设施）

## Impact

**影响的包：** 3 个 app 的 package.json、dashboard/crypto 的组件文件（删除重复）、admin 的 hooks（引用改为共享包）

**依赖：** `@hon/edgeloop/shared-ui` 需声明 `peerDependencies`（react, react-dom）避免多实例

**无破坏性变更：** 组件接口保持兼容，app 侧只需改 import 路径
