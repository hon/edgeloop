# services--trading--summary-core — Phase C 鉴权加固

## MODIFIED Requirements

### Requirement: 总结模板 CRUD
系统 SHALL 提供模板 CRUD 接口：`POST /api/summary/templates`、`GET /api/summary/templates`、`GET /api/summary/templates/:id`、`PUT /api/summary/templates/:id`、`DELETE /api/summary/templates/:id`。所有模板接口 SHALL 经 `requireAuth` 鉴权，从 JWT 解析 `trader_id`（即 `request.user.userId`，UUID），服务端按该 `trader_id` 过滤/归属。模板 `fields` 为 JSONB 数组，结构为 `{id, type, label, required, options?}`。

#### Scenario: 创建模板归属当前用户
- **WHEN** 已鉴权用户 POST 含 name 与 fields JSONB
- **THEN** 返回 201 与新模板（含生成的 id、trader_id=JWT 解析的 userId）

#### Scenario: name 缺失返回 400
- **WHEN** 客户端 POST 无 name 或空 name
- **THEN** 返回 400 错误

#### Scenario: 按策略过滤列表
- **WHEN** 已鉴权用户 GET /api/summary/templates?strategy_id=xxx
- **THEN** 仅返回当前用户绑定该策略的模板

#### Scenario: 删除模板级联删除总结
- **WHEN** 已鉴权用户 DELETE 自己的某模板
- **THEN** 该模板关联 summaries 一并删除，返回 204

#### Scenario: 越权访问他人模板返回 403
- **WHEN** trader A 用自身 token 访问 trader B 的模板（`/api/summary/templates/:B_id`）
- **THEN** 返回 403（trader_id 过滤不匹配）

### Requirement: 总结 CRUD 与字段类型校验
系统 SHALL 提供总结 CRUD 接口：`POST /api/summary`、`GET /api/summary`、`GET /api/summary/:id`、`PUT /api/summary/:id`、`DELETE /api/summary/:id`。所有总结接口 SHALL 经 `requireAuth` 鉴权，从 JWT 解析 `trader_id`。写总结时服务端用 `FieldTypeRegistry` 按模板 `fields` 校验 `answers` 类型合法性，并强制 `summaries.trader_id == round_trips.trader_id`。

#### Scenario: 写总结成功并落模板快照
- **WHEN** 已鉴权用户 POST 含合法 template_id 与按字段类型校验通过的 answers
- **THEN** 返回 201，写入 `template_snapshot` 与 answers，trader_id=JWT 解析的 userId

#### Scenario: 非法字段类型返回 400
- **WHEN** 某 text 字段传入 number，或必填字段缺失
- **THEN** 返回 400，错误指明具体字段与原因

#### Scenario: 同一 RoundTrip 重复提交走 upsert
- **WHEN** 对同一 round_trip_id 重复 POST 总结
- **THEN** 更新已有总结（ON CONFLICT round_trip_id DO UPDATE），不产生重复行

#### Scenario: 模板快照防漂移
- **WHEN** 模板被编辑后，旧总结按原 template_snapshot 展示
- **THEN** 历史总结的字段结构不受影响

#### Scenario: 越权访问他人总结返回 403
- **WHEN** trader A 用自身 token 访问 trader B 的总结（`/api/summary/:B_id` 或 `/api/summary?round_trip_id=B_rt`）
- **THEN** 返回 403（trader_id 过滤不匹配）

### Requirement: RoundTrip 列表查询
系统 SHALL 提供 `GET /api/summary/round-trips` 供前端选择已结算 RoundTrip，仅读同进程内 `round_trips` 表。该接口 SHALL 经 `requireAuth` 鉴权，结果仅返回当前 `trader_id` 下的 closed round_trips。

#### Scenario: 返回当前用户已结算 RoundTrip 列表
- **WHEN** 已鉴权用户 GET /api/summary/round-trips
- **THEN** 返回该用户全部 closed round_trips（含 instrument 展示信息经 instruments 反查）

## ADDED Requirements

### Requirement: summary 路由统一鉴权
`services/trading` 的 summary 路由模块 SHALL 对所有 summary 相关接口（`/api/summary/*` 含 templates、总结 CRUD、round-trips 列表）注册 `requireAuth` preHandler。未携带合法 JWT 的请求 SHALL 被拒绝（生产环境 401）。`trader_id` SHALL 一律取自 `request.user.userId`，不再使用 `DEFAULT_USER_ID` 注入参数。

#### Scenario: 无 token 访问 summary 接口返回 401
- **WHEN** 请求 POST /api/summary/templates 且无 Authorization 头
- **THEN** 返回 401，code `AUTH_MISSING_TOKEN`

#### Scenario: 合法 token 访问正常
- **WHEN** 携带合法 JWT 且 userId 对应真实用户
- **THEN** 接口按该 userId 作为 trader_id 执行，正常返回
