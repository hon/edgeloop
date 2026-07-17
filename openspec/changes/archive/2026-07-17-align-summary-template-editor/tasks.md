## 1. 共享策略 API 模块

- [x] 1.1 新建 `src/apps/crypto/web/src/api/strategies.ts`，从 `pretrade-api.ts` 迁入 `StrategyOption` 接口与 `fetchStrategies()` 实现（含 `/api/strategies` 调用与错误兜底）
- [x] 1.2 改 `src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts`：删除本地 `StrategyOption`/`fetchStrategies` 定义，改为 `export { fetchStrategies, type StrategyOption } from '../../api/strategies'`（re-export 保兼容，零行为变更）
- [x] 1.3 验证：`pnpm --filter @hon/edgeloop/crypto-ui exec tsc --noEmit` 通过，pretrade 页面无 broken import

## 2. Summary 编辑器：策略绑定

- [x] 2.1 在 `SummaryTemplateEditorPage.tsx` 顶部 import `fetchStrategies, type StrategyOption` from `'../api/strategies'`
- [x] 2.2 新增状态 `const [strategyId, setStrategyId] = useState('')` 与 `const [strategies, setStrategies] = useState<StrategyOption[]>([])`；在既有 `useEffect` 中追加 `fetchStrategies().then(setStrategies).catch(() => {})`；编辑加载时 `setStrategyId(t.strategy_id || '')`
- [x] 2.3 在"描述"输入项下方插入"策略"下拉块（与 pretrade 同构）：`<label className="text-sm font-medium text-[var(--foreground)]">策略</label>` + `<select value={strategyId} onChange={e => setStrategyId(e.target.value)} className="...oklch(0.55_0.25_280)...">`（首项 `<option value="">不关联策略</option>`，其下 `strategies.map(s => <option key={s.strategy_id} value={s.strategy_id}>{s.name}</option>)`）
- [x] 2.4 修改 `handleSave` 的 payload：`const payload = { name: name.trim(), description: description.trim() || null, strategy_id: strategyId || undefined, fields }`（确保提交携带 strategy_id）
- [x] 2.5 验证：`SummaryTemplateEditorPage.test.tsx` 新增断言——选择策略后提交的 payload 含 `strategy_id`；`pnpm --filter @hon/edgeloop/crypto-ui test src/pages/summary` 全过

## 3. Summary 编辑器：label 范式对齐

- [x] 3.1 将"模板名称"输入从 `placeholder="模板名称 *"` 改为结构：外层 `flex flex-col gap-1.5` + `<label className="text-sm font-medium text-[var(--foreground)]">模板名称 <span className="text-[oklch(0.55_0.23_25)]">*</span></label>` + `<input placeholder="输入模板名称" className="...oklch(0.55_0.25_280)...">`
- [x] 3.2 将"描述"输入改为 `<label>描述</label>` + `<input placeholder="描述（可选）">`（沿用上述 className 范式）
- [x] 3.3 将每个字段行的"字段名"输入从 `placeholder="字段名 *"` 改为 `<label className="text-sm font-medium text-[var(--foreground)]">{f.required ? '字段名 *' : '字段名'}</label>` + `<input placeholder="字段名称">`，保持 `flex-1` 布局
- [x] 3.4 验证：浏览器 5174 打开 `/summary/templates/create`，确认名称/描述/字段名均有显式 label 且 placeholder 为示例提示（非字段名）

## 4. Summary 编辑器：样式 token 对齐

- [x] 4.1 全文件替换焦点态：将 `focus:border-[var(--brand)] focus:shadow-[0_0_0_2px_var(--brand)/0.3]` 替换为 `focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)]`，与 pretrade 编辑器逐字符一致
- [x] 4.2 卡片/容器间距对齐：字段卡片、预览卡片、添加按钮沿用 `rounded-lg border-[var(--border)] bg-[var(--surface)]` 与 pretrade 同款间距类（preview 标题 `text-xs text-[var(--muted)] uppercase tracking-[0.05em] font-semibold` 保持不变）
- [x] 4.3 验证：并排对比 5174 的 `/summary/templates/create` 与 `/pretrade-check/templates/create`，焦点态颜色、圆角、边框视觉一致

## 5. 自检与回归

- [x] 5.1 跑 `pnpm --filter @hon/edgeloop/crypto-ui test src/pages/summary src/pages/pretrade-check` 全过（确认共享 api 改动未破坏 pretrade 测试）
- [x] 5.2 `pnpm --filter @hon/edgeloop/crypto-ui exec tsc --noEmit` 无类型错误
- [x] 5.3 grem 扫描确认无残留 `../pretrade-check/pretrade-api` 引用 `fetchStrategies`（仅允许 re-export 行）
