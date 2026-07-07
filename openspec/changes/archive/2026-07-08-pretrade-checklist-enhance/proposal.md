## Why

盘前检查模版当前只支持扁平结构（`CheckItem[]`：id、type、label、description、weight、max_score），无法满足真实交易场景中评分选项（options）、分类（category）、必填标记（required）等需求。同时模版缺少 `suggestions`（评分→建议文案映射）字段，只能硬编码在前端。需要将数据模型对齐 `_temp/crypto-checklist.json` 的实际业务结构。

## What Changes

### 后端
1. `pretrade_templates` 表增加 `suggestions JSONB NOT NULL DEFAULT '[]'` 列
2. 将 `_temp/crypto-checklist.json` 的 `suggestions` 写入已有模版记录，`items` 写入 `items` 字段
3. `pretrade.ts` 服务端代码适配新的 `suggestions` 字段（CREATE TABLE IF NOT EXISTS + API 返回）

### 前端
1. `CheckItem` 接口扩展：新增 `category`、`required`、`options[]`，废弃 `weight`/`max_score`
2. 按钮重构：
   - `+添加勾选项` → `+添加检查项`
   - 每个评分型检查项内部增加 `+添加打分项` 按钮（为 options 添加条目）
3. 表单升级：支持 category 分类输入、required 复选框、options 列表编辑（label + value + default）
4. 模版详情/编辑页渲染新版 CheckItem 数据

## Capabilities

### New Capabilities
- `pretrade--template-suggestions`: 盘前检查模版的评分—建议文案映射（suggestions JSONB 字段）

### Modified Capabilities
- `services--trading`: 盘前检查模版的 items 结构扩展（新增 options/category/required，废弃 weight/max_score）

## Impact

- **DB**: `pretrade_templates` 加 `suggestions` 列，已有记录通过迁移脚本填充数据
- **API**: `GET/PUT /api/pretrade/templates/:id` 的返回/请求体中增加 `suggestions` 字段，`items` 结构扩展
- **前端**: `PretradeTemplateCreatePage.tsx`（编辑页）表单重构，`pretrade-api.ts` 类型更新
- **非破坏性**: 后端接口保持向后兼容，旧版 items 仍可读取（options 为空时回退到 label 显示）
