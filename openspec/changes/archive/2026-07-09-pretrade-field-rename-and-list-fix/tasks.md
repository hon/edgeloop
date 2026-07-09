## 1. 后端 — 数据库与查询

- [x] 1.1 `pretrade_templates.suggestions` → `status` 列重命名（幂等 migration 块）
- [x] 1.2 checks 列表查询增加 LEFT JOIN instruments 取 instrument_name
- [x] 1.3 checks 列表查询增加 LEFT JOIN pretrade_templates 取 template_name
- [x] 1.4 CREATE check 的 RETURNING 子句增加 template_name/instrument_name 子查询
- [x] 1.5 UPDATE check 的 RETURNING 子句增加 template_name/instrument_name 子查询
- [x] 1.6 create check 时自动填充 template JSONB 中的 name
- [x] 1.7 GET /api/pretrade/checks/:id 返回 instrument_name + template_name

## 2. 前端 — 列表页改造

- [x] 2.1 列重排：标的 → 模版 → 状态 → 评分 → 时间 → 操作
- [x] 2.2 标的列：显示 instrument_name（从 API 响应取）
- [x] 2.3 模版列：显示 template_name（从 API 响应取）
- [x] 2.4 状态列：显示原始值（passed/failed/pending）而非中文映射

## 3. 前端 — 表单页修复

- [x] 3.1 编辑模式标的预填：移除未定义的 setInstrumentId，改用 searchQuery/selectedInstrument
- [x] 3.2 保存时通过 computedStatus 计算并提交 status 字段
- [x] 3.3 CheckRow 接口增加 instrument_name/template_name 字段定义

## 4. 测试与验证

- [x] 4.1 编译检查无 TypeScript 错误
- [x] 4.2 服务启动正常，migration 幂等执行
- [x] 4.3 列表页显示 instruments 和 template 名称正确
- [x] 4.4 表单创建/编辑正常保存 status
