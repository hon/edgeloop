## 1. 操作列类型注册（summary-actions）

- [x] 1.1 在 `SummaryTemplateListPage.tsx` 顶部 import 加入 `TableView, registerColumnType, isColumnTypeRegistered, type ColumnSchema, type CellRenderer, type CellFormatter`（来自 `@hon/edgeloop/grid-engine`），并从 `'../../api/strategies'` 引入 `fetchStrategies`（与编辑器页同路径）
- [x] 1.2 组件内用 `isColumnTypeRegistered('summary-actions')` 守卫，注册 `summary-actions` 列类型：renderer 返回 `<div className="flex gap-3"><Link to={/summary/templates/${id}/edit} className="text-[oklch(0.55_0.25_280)] hover:underline text-xs">编辑</Link><button onClick={() => handleDelete(id, name)} className="text-[oklch(0.55_0.23_25)] hover:underline text-xs bg-transparent border-0 cursor-pointer">删除</button></div>`；`editor: () => null`、`formatter: (() => '')`

## 2. 数据加载与策略名 enriched

- [x] 2.1 `handleDelete` 改为 `async (id: string, name: string)` 签名，内部 `if (!window.confirm(\`确定删除模版「${name}」？\`)) return`（与盘前同款带名确认）
- [x] 2.2 `useEffect` 改为并行加载：`Promise.all([fetchTemplates(), fetchStrategies().catch(() => [])]).then(([ts, ss]) => { setTemplates(ts); setStrategyMap(new Map(ss.map(s => [s.strategy_id, s.name]))); }).catch(err => setError(...)).finally(() => setLoading(false))`；新增 `const [strategyMap, setStrategyMap] = useState<Map<string,string>>(new Map())`
- [x] 2.3 `useMemo` 将 `templates` enriched：`templates.map(t => ({ ...t, strategy_name: t.strategy_id ? (strategyMap.get(t.strategy_id) ?? '') : '', _fieldCount: \`${t.fields.length} 个字段\` }))`（字段数列文本）

## 3. 表格渲染与列 schema

- [x] 3.1 定义 `columns: ColumnSchema[]`：`名称(name,180,sortable)`、`策略(strategy_name,140,sortable)`、`描述(description,240)`、`字段数(_fieldCount,120)`、`操作(actions,'summary-actions',120,filterable:false)`
- [x] 3.2 非空列表分支改为 `<TableView rows={enrichedTemplates} columns={columns} className="w-full" />`（替换原 `grid gap-3` 卡片 map）

## 4. 加载 / 错误 / 空态结构对齐

- [x] 4.1 加载态与错误态均包裹 `app-header`（`<h1>模版列表</h1>`）；错误态按钮 `className="mt-4 px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm"` 触发 `window.location.reload()`
- [x] 4.2 空态改为 `<div className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center"><p className="text-[var(--muted)] mb-4">暂无模版</p><Link to="/summary/templates/create" className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm no-underline">创建第一个模版</Link></div>`

## 5. header 与 CTA token 对齐

- [x] 5.1 正常态 header 改为 `flex items-center justify-between`：左侧 `<div><h1>模版列表</h1><p className="app-subtitle">总结模版管理，配置复盘字段</p></div>`，右侧新建按钮 `className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm no-underline hover:bg-[oklch(0.40_0.20_280)] transition-colors"` 文案「+ 新建模版」
- [x] 5.2 全文件移除所有 `var(--brand)` 与 `bg-transparent border-0`（仅保留删除按钮所需），确认无残留蓝色 token

## 6. 测试

- [x] 6.1 新建 `src/apps/crypto/web/src/pages/summary/test/SummaryTemplateListPage.test.tsx`：mock `./summary-api`（`fetchTemplates` 返回 2 条含/不含 strategy_id 的模板、`deleteTemplate` 成功）、mock `'../../api/strategies'`（`fetchStrategies` 返回 `[{strategy_id:'s1', name:'动量策略'}]`）；断言：渲染出现「模版列表」标题与「总结模版管理」副标题；表格含「名称/策略/描述/字段数/操作」列头；策略列对绑定模板显示「动量策略」、对未绑定显示空；点击删除触发 `confirm` 且调用 `deleteTemplate`；空列表渲染「创建第一个模版」按钮
- [x] 6.2 运行 `pnpm --filter @hon/edgeloop/crypto-ui test src/pages/summary` 确认全过

## 7. 类型检查与验证

- [x] 7.1 运行 `pnpm --filter @hon/edgeloop/crypto-ui exec tsc --noEmit` 无类型错误
- [x] 7.2 浏览器 5174 打开 `/summary/templates`，确认表格结构、品牌紫 CTA、策略列、空态按钮与 `/pretrade-check/templates` 视觉一致
- [x] 7.3 自检清单：spec 的 3 条 requirement 均有对应实现；无 `var(--brand)` 残留；`strategy_name` 仅前端 enriched（无后端改动）
