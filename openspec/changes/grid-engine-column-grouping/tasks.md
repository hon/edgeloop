## 1. ColumnSchema 类型扩展

- [x] 1.1 在 `src/shared/grid-engine/src/types.ts` 的 `ColumnSchema` 接口添加 `groupId?: string` 和 `groupTitle?: string` 字段，加 TSDoc 注释说明各自用途
- [x] 1.2 在 `src/shared/grid-engine/src/index.ts` 的重导出中确认 `ColumnSchema` 已自动包含新增字段（类型重导出无需改动）
- [x] 1.3 运行类型检查确认无破坏性变更：`pnpm --filter @hon/edgeloop/grid-engine typecheck` ✅

## 2. TanStackAdapter 分组转换

- [x] 2.1 修改 `src/shared/grid-engine/src/adapter/TanStackAdapter.ts` 的 `createTanStackColumns` 函数：
  - 遍历 `columns` 数组，按 `groupId` 分组
  - 同一 `groupId` 的列包裹在带 `columns: ColumnDef[]` 子属性的 group ColumnDef 下
  - group ColumnDef 的 `header` 使用组首列的 `groupTitle`，设置为不可排序/不可过滤
  - 不带 `groupId` 的列和不同组的列保持平铺
  - 保持原有列顺序

- [x] 2.2 运行类型检查：`pnpm --filter @hon/edgeloop/grid-engine typecheck` ✅

## 3. 测试覆盖

- [x] 3.1 在 `src/shared/grid-engine/test/adapter/TanStackAdapter.test.ts` 新增分组测试用例：
  - 单组列 → 输出嵌套 ColumnDef
  - 多组混合列 → 平铺与嵌套并存
  - 无分组列 → 输出与原行为一致
  - groupTitle 只在首个列上设置
  - 附加边界测试：单列组、全部有 groupId、同 groupId 隔断分裂

- [x] 3.2 运行测试确保全部通过：`pnpm --filter @hon/edgeloop/grid-engine test` ✅ 87/87

## 4. 验证

- [x] 4.1 确认 `TableView` 无需任何改动即可正确渲染嵌套表头（TanStack 原生支持）
- [x] 4.2 确认现有 `GridSchema` 测试（无 groupId）全部通过，无回归 ✅
