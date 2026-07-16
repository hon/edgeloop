## 1. 依赖修复（shared/ui）

- [x] 1.1 `src/shared/ui/package.json` — 补 `@hon/edgeloop-types: workspace:*` 到 `dependencies`
- [x] 1.2 worktree 内 `pnpm install --force` 建立软链 + `pnpm --filter @hon/edgeloop-types build` 生成 `dist/`

## 2. grid-engine 未使用导入清理（9 处）

- [x] 2.1 `src/shared/grid-engine/src/types.ts` — `GridSchema<TData>` 泛型移除为 `GridSchema`，同步更新 5 处调用（`GridEngine.ts:43`、`useGridEngine.ts:61`、`useGridEngine.test.ts:11`、`GridEngine.test.ts:12`、`TradingHistoryPage.tsx:139`）+ README 文档（`GridSchema<TData>`→`GridSchema`）
- [x] 2.2 `src/shared/grid-engine/src/hooks/useGridView.ts:10` — 删 `useMemo` 导入
- [x] 2.3 `src/shared/grid-engine/src/registry/default-types.ts:13` — 删 `CellFilterMatcher` 导入
- [x] 2.4 `src/shared/grid-engine/src/registry/default-types.ts:87` — `ratingEditor` 解构删 `autoFocus`
- [x] 2.5 `src/shared/grid-engine/src/engine/GridEngine.ts:56` — 删 `currentViewIndex` 声明 + `~272` 写入行
- [x] 2.6 `src/shared/grid-engine/src/views/CellEditorScheduler.tsx:10` — 删 `useEffect`/`useRef` 导入
- [x] 2.7 `src/shared/grid-engine/src/views/TableView.tsx:98` — `wrapperClassName` 改为应用到 `ge-wrapper` 容器

## 3. crypto-ui/components 清理（6 处）

- [x] 3.1 `src/apps/crypto/web/src/components/FullscreenPlugin.tsx:36` — 删未使用 `editor` + `useLexicalComposerContext` 导入
- [x] 3.2 `src/apps/crypto/web/src/components/RichEditor.tsx:1` — 删未使用 `ReactNode` 导入
- [x] 3.3 `src/apps/crypto/web/src/components/RichEditor.tsx:178` — `placeholder={null}` 替代 `aria-placeholder` 违例
- [x] 3.4 `src/apps/crypto/web/src/components/RichEditor.tsx:224/271` — `TextFormatType` 类型断言
- [x] 3.5 `src/apps/crypto/web/src/components/RichEditor.tsx:314/317` — `HeadingTagType` 类型断言

## 4. pretrade-check 修复（4 处）

- [x] 4.1 `PretradeCheckListPage.test.tsx:10` — `require('react')` 改 `import { createElement }`
- [x] 4.2 `PretradeTemplateCreatePage.tsx:159` — `emptyItem('score')` → `emptyItem()`
- [x] 4.3 `PretradeTemplateCreatePage.tsx:282` — 删未使用 `itemIdx`
- [x] 4.4 `pretrade-api.ts:356` — 补 `template_name`/`instrument_name` 必填字段

## 5. 验证

- [x] 5.1 `pnpm --filter @hon/edgeloop/crypto-ui typecheck` → 0 errors
- [x] 5.2 `pnpm --filter @hon/edgeloop/grid-engine typecheck` → 0 errors
- [x] 5.3 `pnpm --filter @hon/edgeloop/ui typecheck` → 0 errors
- [x] 5.4 提交 worktree 变更到 `opsx/crypto-ui-typecheck-cleanup` 分支
- [x] 5.5 安全扫描 + 代码审查通过
- [x] 5.6 沉淀 `lesson-039`：workspace 包漏声明内部依赖导致 typecheck 连锁失败
