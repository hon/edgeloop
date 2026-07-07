## 1. 后端 — pretrade_templates 增加 suggestions 列

**上下文**：`pretrade.ts` 的自动建表段中增加 `suggestions` 列（幂等 ALTER TABLE）。已有模版使用 `_temp/crypto-checklist.json` 数据填充。

编辑 `src/services/trading/server/pretrade.ts`：

1. 在 `CREATE TABLE IF NOT EXISTS pretrade_templates` 建表段后追加 `ALTER TABLE`：
```ts
await sql`
  ALTER TABLE pretrade_templates
    ADD COLUMN IF NOT EXISTS suggestions JSONB NOT NULL DEFAULT '[]'
`
```

**验证**：`pnpm --filter @hon/edgeloop/service-trading dev` 启动无误（或编译检查）

## 2. 数据填充 — 写入 suggestions 和 items

**上下文**：读取 `_temp/crypto-checklist.json`，将 `suggestions` 和 `items` 写入目标模版 `ptmpl_3b308383-6703-4a94-af2d-1fac40b64b22`。

新建迁移脚本 `scripts/seed-pretrade-checklist.ts`：

```ts
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL!)
const raw = JSON.parse(readFileSync('_temp/crypto-checklist.json', 'utf-8'))
const { suggestions, items } = raw

await sql`
  UPDATE pretrade_templates SET
    suggestions = ${sql.json(suggestions)},
    items = ${sql.json(items)}
  WHERE id = 'ptmpl_3b308383-6703-4a94-af2d-1fac40b64b22'
`
console.log('Done')
await sql.end()
```

执行：
```bash
DATABASE_URL=postgres://ta:ta_dev@localhost:5432/edgeloop npx tsx scripts/seed-pretrade-checklist.ts
```

**验证**：查询 PG 确认数据已写入：
```sql
SELECT id, name, suggestions, items->>0 FROM pretrade_templates WHERE id = 'ptmpl_3b308383-6703-4a94-af2d-1fac40b64b22';
```

## 3. 前端 — CheckItem 接口扩展 + API 类型对齐

**上下文**：`pretrade-api.ts` 中 `CheckItem` 接口增加新字段，`PretradeTemplate` 接口增加 `suggestions`。

编辑 `src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts`：

1. `CheckItem` 接口替换为：
```ts
/** 检查项：勾选或打分 */
export interface CheckItem {
  id: string
  type: 'check' | 'score'
  label: string
  description: string
  /** 分类标签，如"标的条件"、"身心条件"、"外部条件" */
  category?: string
  /** 是否必填 */
  required?: boolean
  /** 评分选项（type=score 时使用） */
  options?: CheckItemOption[]
}

/** 检查项评分选项 */
export interface CheckItemOption {
  label: string
  value: number
  /** 是否为默认选中项 */
  default?: boolean
}
```

2. `PretradeTemplate` 增加：
```ts
export interface PretradeTemplate {
  // ... 现有字段不变 ...
  suggestions?: Suggestion[]
}

/** 评分—建议映射 */
export interface Suggestion {
  type: 'error' | 'warning' | 'info' | 'success'
  threshold: number
  text: string
  rank: string
}
```

3. `updateTemplate` / `createTemplate` 参数类型更新以支持 `suggestions`

**验证**：`pnpm --filter @hon/edgeloop/crypto-web build` 通过

## 4. 前端 — 编辑页表单重构（PretradeTemplateCreatePage.tsx）

**上下文**：重构编辑页表单，支持新 CheckItem 结构的交互。

编辑 `src/apps/crypto/web/src/pages/pretrade-check/PretradeTemplateCreatePage.tsx`：

### 4a. 按钮和外层结构调整

```tsx
// 顶部按钮
<button onClick={() => addItem('check')}>+ 添加检查项</button>
// 删除原来的 "+ 添加打分项" 顶部按钮
```

### 4b. 每个检查项的渲染升级

每个 item 卡片包含：
- type 切换（下拉框：勾选/打分）
- label 输入（名称）
- description 输入（说明）
- category 输入（分类，如"标的条件"、"身心条件"、"外部条件"）
- required 复选框（是否必填）
- 如果是 `type='score'` 评分型，渲染 `options` 编辑器：
  - 每个 option：label 输入 + value 数字输入 + default 复选框
  - `+添加打分项` 按钮（添加空 option 到 options 数组）
  - 每个 option 有删除按钮

```tsx
const addOption = (idx: number) => {
  setItems(prev => prev.map((item, i) =>
    i === idx
      ? { ...item, options: [...(item.options || []), { label: '', value: 0 }] }
      : item
  ))
}

const updateOption = (itemIdx: number, optIdx: number, key: string, value: unknown) => {
  setItems(prev => prev.map((item, i) =>
    i === itemIdx
      ? {
          ...item,
          options: (item.options || []).map((opt, j) =>
            j === optIdx ? { ...opt, [key]: value } : opt
          ),
        }
      : item
  ))
}

const removeOption = (itemIdx: number, optIdx: number) => {
  setItems(prev => prev.map((item, i) =>
    i === itemIdx
      ? { ...item, options: (item.options || []).filter((_, j) => j !== optIdx) }
      : item
  ))
}
```

### 4c. emptyItem 更新

```tsx
const emptyItem = (type: 'check' | 'score' = 'check'): CheckItem => ({
  id: `new-${++itemIdCounter}`,
  type,
  label: '',
  description: '',
  category: '',
  required: false,
  options: type === 'score' ? [] : undefined,
})
```

**验证**：`pnpm --filter @hon/edgeloop/crypto-web build` 通过，页面手动测试

## 5. 验证 — Typescript 编译 + 页面功能自测

1. `pnpm --filter @hon/edgeloop/service-trading build`（后端编译）
2. `pnpm --filter @hon/edgeloop/crypto-web build`（前端编译）
3. 页面手动验证：
   - 加载编辑页 `http://localhost:5174/pretrade-check/templates/ptmpl_3b308383-6703-4a94-af2d-1fac40b64b22/edit`
   - 确认 options/category/required 显示
   - 确认 `+添加检查项` 按钮和 `+添加打分项` 按钮工作
   - 保存后刷新确认数据持久化

## 6. 自检清单

- [ ] spec coverage：suggestions 读写、items 扩展结构、前端新字段交互，每个 scenario 有测试覆盖
- [ ] placeholder scan：确认无 TODO/FIXME 遗留
- [ ] type consistency：前后端 CheckItem 类型对齐，options 结构一致
- [ ] 幂等处理：ALTER TABLE ADD COLUMN IF NOT EXISTS
- [ ] 向后兼容：旧版 items（无 options/category/required）可正常加载展示
