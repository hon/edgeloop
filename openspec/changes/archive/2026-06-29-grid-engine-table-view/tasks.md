## 1. TableView 组件实现

- [x] 1.1 创建 `src/shared/grid-engine/src/views/TableView.tsx` —— 主组件，使用 `useReactTable` 集成 TanStack Table v8，处理 GridStatus 四种状态（loading/error/empty/ready）
- [x] 1.2 创建 `src/shared/grid-engine/src/views/index.ts` —— views 目录桶导出
- [x] 1.3 更新 `src/shared/grid-engine/src/index.ts` —— 添加 TableView 导出

## 2. 组件测试

- [x] 2.1 创建 `src/shared/grid-engine/test/views/TableView.test.tsx` —— 覆盖 loading/error/empty/ready 状态渲染
- [x] 2.2 测试列可见性控制（hiddenColumns 隐藏/显示）
- [x] 2.3 测试 standalone rows 模式（无 engine 实例）

## 3. 类型检查与验证

- [x] 3.1 运行 `pnpm --filter @hon/edgeloop/grid-engine typecheck` 确认零类型错误
- [x] 3.2 运行 `pnpm --filter @hon/edgeloop/grid-engine test` 确认全部测试通过（51/51）
