## Context

盘前检查模版当前使用扁平的 `CheckItem` 结构：

```ts
interface CheckItem { id, type, label, description?, weight?, max_score? }
```

`_temp/crypto-checklist.json` 展示了真实业务需求：每个检查项需要支持多个评分选项（options[]）、分类（category）、必填标记（required），以及模版级别的评分→建议文案映射（suggestions）。

当前 `pretrade_templates` 表只有 `items JSONB` 字段，缺少 `suggestions`。模版通过 `strategy_id` 引用策略表（已有 `market_type`），因此 `market_type` 不需要冗余存储。

## Goals / Non-Goals

**Goals:**
- `pretrade_templates` 表新增 `suggestions` 列
- 用 `_temp/crypto-checklist.json` 数据填充已有模版记录
- 前端 `CheckItem` 类型扩展（options/category/required）
- 编辑页表单支持新字段渲染和交互
- 每个评分型检查项内部有 `+添加打分项` 按钮（向 options 添加条目）

**Non-Goals:**
- 不修改 `strategies` 表（market_type 通过 JOIN 获取）
- 不拆分 `PretradeTemplateCreatePage.tsx` 为多个组件（保持单文件）
- 不涉及盘前检查记录（`pretrade_checks`）的交互升级
- 不改动 pretrade-check 列表页和详情页（仅编辑页）

## Decisions

### 1. suggestions 存储方式
- **选择**: `ALTER TABLE pretrade_templates ADD COLUMN suggestions JSONB NOT NULL DEFAULT '[]'`
- **理由**: 与 items 一样是 JSONB，模式一致。新增列而非新建关联表，避免 `N+1` 查询
- **放弃**: 独立 `template_suggestions` 表——过度设计，suggestions 不会独立于模版存在

### 2. CheckItem 接口升级（前后端一致）

```
// 旧
interface CheckItem {
  id: string; type: 'check' | 'score'
  label: string; description?: string
  weight?: number; max_score?: number
}

// 新
interface CheckItem {
  id: string; type: 'check' | 'score'
  label: string; description: string    // 必填
  category?: string                     // 分类（标的条件/身心条件/外部条件）
  required?: boolean                    // 是否必填
  options?: {                           // 评分选项（type=score 时使用）
    label: string; value: number; default?: boolean
  }[]
}
```

- `weight`/`max_score` 废弃，由 `options` 替代
- `description` 由可选改为必填
- 后端 `TemplateRow.items: unknown` 不变（始终 JSONB 反序列化）

### 3. DB 变更不走独立迁移文件
- `pretrade_templates` 在 `pretrade.ts` 中以 `CREATE TABLE IF NOT EXISTS` + `ALTER TABLE ADD COLUMN IF NOT EXISTS` 方式幂等管理（已有先例：user_id 列），不走 sync-engine 的迁移体系
- 新增列直接加 `ALTER TABLE IF NOT EXISTS` 到 `pretradeRoutes` 函数开头

### 4. 数据填充不走迁移脚本
- 读取 `_temp/crypto-checklist.json`，拼 SQL 直接 UPDATE 目标模版
- 一次性操作，不纳入 CI

## Risks / Trade-offs

- **[兼容性]** 旧版模版（无 `options`、`category`）加载时前端需空安全处理 → 前端渲染时检查 `item.options?.length`，若无则退化为纯文本显示
- **[数据一致性]** `suggestions` 与策略绑定但不从策略派生 → 用户需手动维护，模版更新时 `suggestions` 不会自动与策略评分逻辑同步
- **[UI 复杂度]** `options` 列表编辑（label + value + default 勾选）增加表单层数 → 保持单文件内联渲染，不引入拖拽排序等高级交互

## Migration Plan

1. `ALTER TABLE pretrade_templates ADD COLUMN IF NOT EXISTS suggestions JSONB NOT NULL DEFAULT '[]'`
2. 执行单次 UPDATE 写入 `suggestions` 和 `items` 数据
3. 部署前端代码（编辑页表单重构）
