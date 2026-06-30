## 1. 准备 shared-ui 目录和依赖

- [x] 1.1 在 shared-ui 创建 `src/components/ui/` 和 `src/lib/` 目录
- [x] 1.2 更新 shared-ui `package.json` 新增 peerDependencies：cva、clsx、tailwind-merge、lucide-react、radix-ui

## 2. 迁移组件到 shared-ui

- [x] 2.1 复制 `lib/utils.ts` 到 shared-ui（将 `@/lib/utils` 路径改为相对路径 `../../lib/utils`）
- [x] 2.2 复制 button.tsx 到 shared-ui（更新 import 为相对路径）
- [x] 2.3 复制 card.tsx 到 shared-ui
- [x] 2.4 复制 dialog.tsx 到 shared-ui（更新 Button import 为相对路径）
- [x] 2.5 复制 input.tsx 到 shared-ui
- [x] 2.6 复制 select.tsx 到 shared-ui
- [x] 2.7 复制 table.tsx 到 shared-ui
- [x] 2.8 复制 tabs.tsx 到 shared-ui
- [x] 2.9 复制 badge.tsx 到 shared-ui

## 3. 更新 shared-ui 导出

- [x] 3.1 在 shared-ui `index.ts` 导出所有 UI 组件 + cn 函数

## 4. 更新 admin 引用

- [x] 4.1 更新 admin 各组件的 import 路径为 `@hon/edgeloop/shared-ui`
- [x] 4.2 删除 admin 本地 `src/components/ui/` 和 `src/lib/utils.ts`
- [x] 4.3 确认 admin 构建通过

## 5. 安装 crypto 和 a-shares 依赖

- [x] 5.1 crypto-ui 安装 radix-ui、cva、clsx、tailwind-merge、lucide-react
- [x] 5.2 a-shares-ui 安装 radix-ui、cva、clsx、tailwind-merge、lucide-react
- [x] 5.3 pnpm install 验证

## 6. 验证

- [x] 6.1 admin 构建通过
- [x] 6.2 admin 测试通过
- [x] 6.3 crypto 构建通过
- [x] 6.4 crypto 测试通过
- [x] 6.5 a-shares 构建通过
- [x] 6.6 a-shares 测试通过
