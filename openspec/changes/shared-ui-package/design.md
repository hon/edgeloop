## Context

三个前端应用各自维护了完全相同的 `useApiCall` hook、`withRetry` 工具函数，以及 dashboard 和 crypto 之间几乎完全相同的扫描组件。当前 `src/shared/` 下只有后端基础设施包（core-types、errors、proto、telemetry），没有前端共享层。

pnpm workspace 已配置 `src/shared/*` 的通配规则，新增包无需修改 workspace 配置。

## Goals / Non-Goals

**Goals:**
- 消除三个 app 之间的代码重复（`useApiCall` x3、`withRetry` x2、扫描组件 x2）
- 建立统一的前端共享入口，后续新 app 可直接复用
- 保持组件接口向后兼容，app 侧只需改 import 路径
- 共享包声明 peerDependencies，避免 React 多实例问题

**Non-Goals:**
- 不引入 Tailwind CSS、shadcn/ui 或其他样式体系（留待后续步骤）
- 不重构现有组件的内部实现或样式
- 不改变各 app 的构建配置或部署方式

## Decisions

### Decision 1: 包位置 `src/shared/ui/` 而非独立顶级目录
- **原因：** `pnpm-workspace.yaml` 已包含 `src/shared/*`，无需改配置
- **备选：** `packages/ui/` — 与当前 `src/` 层级结构不一致，且需要改 workspace 配置
- **备选：** `src/apps/ui-kit/` — 语义混淆（它不是 app，是 library）

### Decision 2: 组件保留现有 CSS 方案，不统一迁移
- dashboard 和 crypto 使用 CSS 自定义属性（暗色主题），admin 使用 inline styles
- 提取后保持各自样式不变，不在共享层强加统一主题
- **理由：** 避免一次性引入样式体系变更的风险；后续接入 Tailwind/shadcn 时可以逐步迁移

### Decision 3: 使用 `peerDependencies` 而非 `dependencies`

```json
{
  "peerDependencies": {
    "react": "^19.1.0",
    "react-dom": "^19.1.0"
  }
}
```

- **原因：** 避免 pnpm workspace 下 React 多实例问题。各 app 的 React 版本由各自的 `package.json` 锁定，共享包只声明契约

### Decision 4: 提取策略按接口稳定性排序
- P0（稳/通用）：`useApiCall`、`withRetry` — 接口稳定，3 个 app 都可用
- P1（主体一致，略有差异）：`MarketSelector`、`RulePicker`、`ScanButton`、`ScanResult` — dashboard 和 crypto 几乎相同，通过 props 适配差异
- 保留各 app 中完全独立的业务组件（admin 的 `layout/`、`pages/` 等）不动

## Risks / Trade-offs

- **组件接口分歧风险** → 共享包版本化，各 app 锁定自己的版本；如有分歧需求，通过 props/扩展方式兼容
- **React 版本不一致** → peerDependencies 声明范围 `^19.1.0`，安装时 pnpm 会给出警告
- **admin 的 `useApiCall` 可能有微小差异** → 提取前先对齐三个版本的实现，以 dashboard 版本的完整功能为准（已包含 loading/error/retry 状态机）
