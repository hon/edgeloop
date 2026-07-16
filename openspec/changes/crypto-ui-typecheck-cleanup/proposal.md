## 变更概要

清理 `@hon/edgeloop/crypto-ui` 前端包中**预存的 20 个 TypeScript typecheck 错误**，使 `pnpm --filter @hon/edgeloop/crypto-ui typecheck` 归零。

## 背景

`crypto-ui` 长期存在 20 个 typecheck 错误（TS2307 / TS7006 / TS6133 / TS2322 / TS2345 / TS2554 / TS2591 / TS2739），CI 中 typecheck 步骤被静默跳过或标记为已知技术债。本次变更一次性消除这些错误，恢复 typecheck 门禁有效性。

## 根因分析

| 错误簇 | 根因 | 修复 |
|--------|------|------|
| 19 个 TS2307 + 连锁 TS7006（shared/ui） | `shared/ui/package.json` 漏声明对 `@hon/edgeloop-types`（= `src/shared/core-types`）的 `workspace:*` 依赖，pnpm 严格布局下无 symlink → 模块解析失败 → 下游全部塌成隐式 any | 补 `@hon/edgeloop-types: workspace:*` 依赖 + `pnpm install --force` 建软链 + 构建 core-types 的 `dist/` |
| grid-engine 9 处 TS6133 | 未使用的导入/泛型/参数（`GridSchema<TData>` 冗余泛型、`useMemo`/`useRef`/`useEffect`/`CellFilterMatcher`/`autoFocus`/`currentViewIndex`/`wrapperClassName` 声明） | 外科手术式删除；`wrapperClassName` 改为真正应用到 `ge-wrapper` 容器（此前是死属性） |
| RichEditor 5 处（TS6133/TS2322/TS2345） | Lexical 库类型收紧：`ContentEditable` props 联合类型、`TextFormatType`/`HeadingTagType` 字面量类型 | 移除未使用 `ReactNode`/`editor` 导入；`ContentEditable` 改用 `placeholder={null}` 分支；对已知值做精确 `as` 类型断言 |
| pretrade-check 4 处 | 测试用 `require('react')`、冗余参数 `emptyItem('score')`、未使用 `itemIdx`、mock 数据缺 `PretradeCheck` 必填字段 | ESM `import` 替代 `require`；去冗余参数/索引；补全 `template_name`/`instrument_name` |

## 范围与边界

- **IN**：上述 20 个已知 typecheck 错误的修复 + 同步修复 `wrapperClassName` 死属性导致的样式静默丢失（属预期行为修正）
- **OUT**：不修改任何业务逻辑、不新增功能、不重构 grid-engine 架构、不调整 Lexical 富文本能力

## 验证

- `pnpm --filter @hon/edgeloop/crypto-ui typecheck` → 0 errors
- `pnpm --filter @hon/edgeloop/grid-engine typecheck` → 0 errors
- `pnpm --filter @hon/edgeloop/ui typecheck` → 0 errors
