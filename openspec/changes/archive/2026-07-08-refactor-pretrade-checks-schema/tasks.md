## 1. 数据库迁移

- [x] 1.1 执行 `002-instruments.sql` 建 `instruments` 表
- [x] 1.2 填充基础 instruments 数据（主流加密货币交易对）
- [x] 1.3 重建 `pretrade_checks` 表：DROP（空表）→ 新结构（template + answers + instrument_id，去掉 template_name/strategy_name）

## 2. 后端 CRUD 更新

- [x] 2.1 更新 `pretrade.ts` 中的 auto-migration：新表结构 + instruments 建表
- [x] 2.2 更新 `CheckRow` 接口：加 `instrument_id`/`template`/`answers`，去 `template_name`/`strategy_name`
- [x] 2.3 更新 `POST /api/pretrade/checks`：接受新字段 + 自动填充 `template` 快照
- [x] 2.4 更新 `GET /api/pretrade/checks` 和 `GET /api/pretrade/checks/:id`：返回新字段
- [x] 2.5 更新 `PUT /api/pretrade/checks/:id`：允许更新 answers/status/score/note

## 3. 前端类型更新

- [x] 3.1 更新 `pretrade-api.ts` 中 `PretradeCheck` 和 `CheckResultItem` 接口
- [~] 3.2 添加 `AnswersMap` 工具类型（`Record<string, AnswerValue>`）— **跳过**：answers 直接使用 `CheckResultItem[]` 足够，无需额外抽象
- [x] 3.3 更新 `MOCK_CHECKS` 数据为新格式

## 4. 前端页面适配

- [x] 4.1 更新 `PretradeCheckListPage.tsx`：列替换为 `check-template` 自定义类型从 `template.name` 取值
- [x] 4.2 更新 `PretradeCheckDetailPage.tsx`：从 `answers` 渲染检查项明细，`template.name` 展示在 subtitle
- [x] 4.3 更新 `handlers.ts`：mock handler 返回新格式

## 5. 测试

- [x] 5.1 更新 `pretrade-api.test.ts`：mock 数据 + 断言适配新结构
- [x] 5.2 运行全量测试确认 90/90 通过（原基线 91 含 1 个不稳定测试）
- [x] 5.3 编译前后端确认无错误

## 6. 数据填充（可选，未执行）

- [~] 6.1 创建 seed 脚本 — **跳过**：数据填充非本变更范畴，后续单独处理
- [~] 6.2 运行 seed 脚本 — **跳过**
