## Context

Edgeloop 的 shared-ui 包（`@hon/edgeloop/shared-ui`）当前承载 tokens.css、4 个业务组件（MarketSelector/RulePicker/ScanButton/ScanResult）和 hooks/utils。admin 应用在本地 `src/components/ui/` 下有 8 个 shadcn/ui 组件（Button、Card、Dialog、Input、Select、Table、Tabs、Badge）+ `cn()` 工具函数，crypto 和 a-shares 无法访问这些组件。

阶段 1（令牌统一）已完成：tokens.css 供 3 个 app 共享。阶段 2 在此基础上升级 shared-ui 为真正的组件层。

## Goals / Non-Goals

**Goals:**
- 8 个 shadcn 组件从 admin 移到 shared-ui，3 个 app 都能引用
- admin 仍可正常构建和运行，import 路径改为 `@hon/edgeloop/shared-ui`
- crypto 和 a-shares 安装依赖链，但不强制用 shadcn 组件（等阶段 3）
- 所有现有测试通过

**Non-Goals:**
- 不修改 shadcn 组件逻辑（纯移动 + 路径更新）
- 不改 Sidebar/Header/layout 等 admin 业务组件
- crypto/a-shares 的 scanner 组件暂不改为 shadcn（阶段 3）

## Decisions

| 决策 | 选择 | 备选 | 原因 |
|------|------|------|------|
| 依赖策略 | shared-ui 用 `peerDependencies`，各 app 安装自己的副本 | shared-ui 自己 `dependencies` | shadcn 组件是 copy-paste 模式，各 app 版本可能不同；peerDependencies 避免重复打包 |
| import 路径 | shared-ui 内部用相对路径，对外通过 `index.ts` barrel export | 用 `@/` 别名 | shared-ui 不设 vite/tsconfig 别名；对外消费通过包名解析 |
| 组件命名空间 | `@hon/edgeloop/shared-ui/ui` 子路径 | 直接 `@hon/edgeloop/shared-ui` | 保持简单，所有 UI 组件从 `ui/` 子目录 barrel export |
| 图标包 | `lucide-react` 做 peerDependency | 无图标 / 其他图标库 | shadcn 生态默认使用 lucide-react；admin 尚未使用但阶段 3 需要 |

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| shared-ui 新增 peerDependencies 导致安装问题 | pnpm workspace 自动 link，各 app 安装后 pnpm install 验证 |
| `@/lib/utils` 别名在移入 shared-ui 后不工作 | shared-ui 内部改用相对路径 `../lib/utils`；对外暴露 `cn` 函数 |
| admin 的 `@` 别名残留但不再引用 | 保留 tsconfig path（不影响），后续重构可清理 |
| 组件版本不一致（admin vs crypto vs a-shares） | 使用 `workspace:*` 引用确保同一版本 |

## Migration Plan

1. 将 admin 的 8 个组件 + utils.ts 复制到 shared-ui 对应路径
2. 更新 shared-ui 内部 import 路径（`@/lib/utils` → 相对路径，`@/components/ui/button` → 相对路径）
3. 在 shared-ui `package.json` 添加 peerDependencies：cva、clsx、tailwind-merge、lucide-react、radix-ui
4. 更新 shared-ui `index.ts` 导出所有组件 + `cn`
5. 在 admin 更新 import 路径为 `@hon/edgeloop/shared-ui`
6. 删除 admin 的本地 `components/ui/` 和 `lib/utils.ts`
7. 更新 admin `package.json` 保持依赖存在
8. crypto 和 a-shares 安装依赖
9. 构建验证 + 测试
