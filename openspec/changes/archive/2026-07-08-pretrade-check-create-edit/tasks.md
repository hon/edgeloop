## 1. API 层扩展

- [x] 1.1 在 `pretrade-api.ts` 中新增 `createCheck()` 函数：POST `/api/pretrade/checks`，携带 `template_id, instrument_id, answers, score, status, note`
- [x] 1.2 在 `pretrade-api.ts` 中新增 `updateCheck()` 函数：PUT `/api/pretrade/checks/:id`，携带 `answers, score, status, note`
- [x] 1.3 在 `pretrade-api.ts` 中新增 `fetchTemplate()` 按 id 获取模版函数（已有 `fetchTemplate`，确认签名正确）
- [x] 1.4 在 `pretrade-api.test.ts` 中新增 `createCheck`/`updateCheck` 的测试用例

## 2. Mock Handler 扩展

- [x] 2.1 在 `handlers.ts` 中新增 `http.post('/api/pretrade/checks')` handler，返回模拟创建成功响应
- [x] 2.2 在 `handlers.ts` 中新增 `http.put('/api/pretrade/checks/:id')` handler，返回模拟更新成功响应

## 3. PretradeCheckFormPage 组件 — 基础框架

- [x] 3.1 创建 `PretradeCheckFormPage.tsx`，实现组件骨架：useParams 判断 id 是否存在，区分创建/编辑模式，加载模版列表或已有检查记录
- [x] 3.2 实现模版选择器（创建模式）：下拉列表加载 `fetchTemplates()`，选中后加载模版详情
- [x] 3.3 实现编辑模式：从 `fetchCheck(id)` 加载已有记录，预填充模版信息和 answers
- [x] 3.4 实现标的符号输入框 + localStorage 最近符号（最多 8 个，去重）

## 4. PretradeCheckFormPage 组件 — 检查项渲染与评分

- [x] 4.1 实现按 category 分组的检查项渲染：勾选题（type=check）用 toggle/checkbox，打分题（type=score）用按钮组
- [x] 4.2 实现实时评分计算：分类小计 → 权重分 → 综合评分（0-100），显示分类得分卡和进度条
- [x] 4.3 实现建议卡片：从模板 `suggestions[]` 匹配阈值，渲染彩色建议卡
- [x] 4.4 实现保存功能：验证必填项 → `createCheck()`/`updateCheck()` → 跳转回列表页
- [x] 4.5 在 `RoutesConfig.tsx` 中注册 `/pretrade-check/checks/create` 和 `/pretrade-check/checks/:id/edit` 路由

## 5. 测试

- [x] 5.1 创建 `PretradeCheckFormPage.test.tsx`，测试创建模式：页面标题、模版选择、检查项渲染
- [x] 5.2 测试编辑模式：加载已有记录、预填充 answers
- [x] 5.3 测试评分计算：勾选/打分后实时更新评分
- [x] 5.4 测试保存：提交表单后跳转到列表页
- [x] 5.5 测试错误态：API 失败时显示错误信息

## 6. 自检清单

- [x] 6.1 确认 spec coverage：所有 spec requirements 至少有一个对应测试
- [x] 6.2 确认无 placeholder/TODO 残留（除 `ponytail:` 注释外）
- [x] 6.3 确认类型一致性：`PretradeCheck`、`CheckResultItem` 接口与 API 返回一致
- [x] 6.4 确认 `pnpm --filter @hon/edgeloop/crypto-ui test` 全部通过（102 tests, 0 failures）
- [x] 6.5 确认 `pnpm --filter @hon/edgeloop/crypto-ui build` 编译通过
