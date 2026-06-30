## Why

admin 当前独占了 8 个 shadcn/ui 组件（`components/ui/`），crypto 和 a-shares 无法复用。shared-ui 已承载 tokens.css 和业务组件，但没有 shadcn 层。统一组件实现到 shared-ui 是设计系统演进（阶段 2/5）的既定步骤 — 消除 admin 单独维护 shadcn/ui 副本的局面，为阶段 3 scanner 组件重构铺路。

## What Changes

- 将 admin 的 `components/ui/` 下 8 个 shadcn 组件 + `lib/utils.ts`（cn 工具函数）移到 `src/shared/ui/src/components/ui/`
- 更新 admin 的 import 路径为 `@hon/edgeloop/shared-ui`
- 在 shared-ui 的 `package.json` 注册必要的 peerDependencies（cva、clsx、tailwind-merge、lucide-react、radix-ui）
- 删除 admin 的本地 `components/ui/` 和 `lib/utils.ts` 副本
- crypto 和 a-shares 安装依赖链（为阶段 3 准备）

## Capabilities

### New Capabilities
- `shared--ui-kit`: 共享 shadcn/ui 组件层（Button、Card、Dialog、Input、Select、Table、Tabs、Badge）+ cn() 工具函数

### Modified Capabilities
- （无 — 现有 specs 的行为不变）

## Impact

- **src/shared/ui/**:
  - 新增 `src/components/ui/`（8 个组件）和 `src/lib/utils.ts`
  - `package.json` 新增 peerDependencies
  - `index.ts` 新增导出
- **src/apps/admin/web/**:
  - `src/components/ui/` 删除（由 shared-ui 替代）
  - `src/lib/utils.ts` 删除
  - vite.config.ts 中的 `@` 别名保留（其他组件可能仍在使用）
  - 需要安装新的依赖到 package.json
- **src/apps/crypto/web/** 和 **src/apps/a-shares/web/**:
  - `package.json` 安装 radix-ui、cva、clsx、tailwind-merge、lucide-react（依赖就绪）
- 无后端变更
