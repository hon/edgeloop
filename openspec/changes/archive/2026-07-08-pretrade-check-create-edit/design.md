## Context

盘前检查模块当前状态：
- **模版 CRUD** 已完成（`PretradeTemplateListPage` + `PretradeTemplateCreatePage`）
- **检查列表** 已完成（`PretradeCheckListPage`，TableView 展示 mock 数据）
- **检查详情** 已完成（`PretradeCheckDetailPage`）
- **检查创建/编辑** ❌ 缺失 — 链接存在但路由和组件未实现

前端设计约束（基于 `tokens.css` + 现有页面模式）：
- 布局：`app-header` + `app-main` 模式
- 品牌色：`oklch(0.55 0.25 280)` 紫色
- 语义色：`--success`(绿) / `--warning`(黄) / `--error`(红)
- 表单控件：input 聚焦环 `oklch(0.55 0.25 280)`，按钮紫色背景
- 现有所有 pretrade-check 页面风格一致

参考 `checklist.tsx`（第三方实现）的交互模式：
- 按分类展示检查项，实时计算分类权重分
- 综合评分 + 进度条
- 基于总分显示建议卡片

## Goals / Non-Goals

**Goals:**
- 创建检查表：选择模版 → 输入标的 → 逐项作答 → 实时评分 → 保存
- 编辑检查表：加载记录 → 修改作答 → 重新评分 → 保存
- 创建/编辑用同一组件，通过路由参数区分模式
- 保存时自动计算综合评分和状态
- 前端 Mock 数据支持创建/编辑（不需要后端配合即可开发）

**Non-Goals:**
- 不改动模板管理页面（模版 CRUD 已有）
- 不改动检查列表页和详情页
- 不涉及后端数据库迁移（检查记录的创建/编辑 API 新增路由即可）
- 不添加拖拽排序、批量操作等高级交互
- 不涉及 `_temp/crypto-checklist.jsonc` 文件（该文件用于 seed 模版，不直接参与检查记录创建）

## Decisions

### 1. 创建/编辑使用同一组件

- **选择**: `PretradeCheckFormPage.tsx` 通过 `useParams` 判断是否有 `id` 决定模式
- **理由**: 创建和编辑的表单结构完全一致，区别仅在于初始数据加载和提交方式
- **放弃**: 拆分为两个独立页面 — 代码重复，维护成本翻倍

### 2. 前端 Mock 支持创建/编辑

- **选择**: `createCheck()` 和 `updateCheck()` 调后端 API，mock handler 在 dev 阶段返回模拟响应
- **理由**: 与已有模板 API 模式一致（`createTemplate`/`updateTemplate`），后端上线后无需修改前端代码
- **放弃**: 纯前端 localStorage 存数据 — 后端 API 路径确定后仍需重写

### 3. 实时评分用前端计算

- **选择**: 用户在表单中选择/勾选时，前端立即计算分类分和总分，显示进度条和建议卡片
- **理由**: 零延迟反馈，提升 UX。保存时前端将最终评分随请求发送到后端
- **放弃**: 提交到后端再计算评分 — 增加 API 往返，交互滞后

### 4. 页面布局设计

- **选择**: 遵循现有 app-header + app-main 布局，用卡片（`rounded-lg border border-[var(--border)] bg-[var(--surface)]`）分组内容
- **设计元素**:
  - **顶部**：标题 + 保存按钮 + 综合评分 badge
  - **第一步**：选择模版（创建模式）或显示模版名（编辑模式）
  - **第二步**：输入标的符号（带 localStorage 最近使用记录）
  - **评分区**：分类权重卡片 + 综合进度条
  - **建议卡**：基于总分实时更新（红/黄/绿/蓝对应否决/警告/信息/通过）
  - **检查项列表**：按分类分组，勾选型用 radio/checkbox，打分型用按钮组
- **签名元素**: 实时更新的评分进度条 + 动态建议卡片，每次选择都即时反馈
- **配色**: 完全复用 `tokens.css` 中的语义色 — success(绿) / warning(黄) / error(红) / brand(紫)

### 5. API 设计

```
POST   /api/pretrade/checks          → 创建检查记录
  Body: { template_id, instrument_id, answers, score, status, note }
  Response: PretradeCheck

PUT    /api/pretrade/checks/:id       → 更新检查记录  
  Body: { answers, score, status, note }
  Response: PretradeCheck
```

`answers` 格式与已有 `CheckResultItem[]` 一致。

### 6. 评分计算逻辑

- 勾选题（type=check）：通过得该项满分（100/项数），未通过得 0
- 打分题（type=score）：直接取用户选择的 value（0-100）
- 综合评分 = 所有项得分之和 / 项数
- 状态判定：综合评分 ≥ 60 → 'passed'，否则 'failed'
- 必填项（required）未作答 → 不予保存，前端提示

## Risks / Trade-offs

- **[前端计算评分]** 前后端评分逻辑可能不一致 → 后端保存时也做一次计算，以后端为准覆盖
- **[Mock 依赖]** 开发阶段用 MOCK 数据，后端 API 上线后需确认接口契约一致 → handler 中的 check 数据格式与 `PretradeCheck` 类型严格对齐
- **[模版兼容]** 旧版模版可能缺少 `options[]`、`category` 字段 → 前端渲染时空安全处理，退化为纯文本
- **[提交覆盖]** 编辑时多人同时编辑可能覆盖 → MVP 阶段不做乐观锁，后续加 `updated_at` 冲突检测
