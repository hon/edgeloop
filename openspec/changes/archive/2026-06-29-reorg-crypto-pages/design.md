## Context

Crypto Web 应用当前有两个页面级组件（`HomePage.tsx`、`ScannerPage.tsx`）位于 `src/apps/crypto/web/src/` 根目录，与其他基础设施文件（`App.tsx`、`RoutesConfig.tsx`、`main.tsx`、`types.ts` 等）平级混合。随着后续功能增加，更多页面会加入，当前结构不利于快速发现和理解应用的页面组成。

## Goals / Non-Goals

**Goals:**
- 按 React 行业惯例将路由级页面组件归入 `pages/` 目录
- 保持导入路径的最小变更——仅更新引入方路径
- 保持所有测试通过

**Non-Goals:**
- 不改变任何业务逻辑
- 不引入新的目录层级模式（如 features/ 或 modules/），仅添加 pages/ 这一层
- 不动基础设施文件（App.tsx、main.tsx、types.ts、RoutesConfig.tsx 仍留在根目录）

## Decisions

| 决策 | 选型 | 替代方案 | 理由 |
|------|------|---------|------|
| 目录位置 | `src/apps/crypto/web/src/pages/` | `routes/`、`views/` | `pages/` 是 React 生态最普遍的约定（Next.js、Remix、CRA 均使用），认知成本最低 |
| 移动时机 | 现在，只有 2 个页面时 | 等到有 3+ 页面时再重构 | 2 个已是多个——现在建立模式，后续加页面只需直接在 pages/ 加文件，无需重构 |
| 导入路径 | `'./pages/ScannerPage'` | 配置 alias `@pages/` | alias 增加配置复杂度，纯相对路径即可满足当前结构 |

## Risks / Trade-offs

- **[低]** RoutesConfig.tsx 和测试文件需同步更新导入路径。改动量小（3 处 import 更新），漏一处就会编译失败，但 TypeScript 编译能立即捕获。
