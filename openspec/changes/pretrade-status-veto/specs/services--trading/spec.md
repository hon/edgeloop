## MODIFIED Requirements

### Requirement: Trading 聚合服务提供盘前检查 API

后台 SHALL 支持 status_meta JSONB 列存储，移除 CHECK constraint。

- `pretrade_checks` 表 SHALL 移除 `pretrade_checks_status_check` CHECK constraint
- `pretrade_checks` 表 SHALL 新增 `status_meta` JSONB 列（可空，默认 NULL）
- `POST /api/pretrade/checks` 和 `PUT /api/pretrade/checks/:id` SHALL 接受 `status_meta` 字段
- 所有 GET 响应 SHALL 返回 `status_meta` 字段

#### Scenario: CREATE 接受 status_meta
- **WHEN** 客户端 POST /api/pretrade/checks 携带 `{ status: 'error', status_meta: { type: 'error', rank: 'C', text: '...' } }`
- **THEN** 服务端 SHALL 保存 status_meta 到数据库
- **AND** 返回的响应包含 status_meta 字段

#### Scenario: UPDATE 接受 status_meta
- **WHEN** 客户端 PUT /api/pretrade/checks/:id 携带 `status_meta`
- **THEN** 服务端 SHALL 更新 status_meta 列
- **AND** 返回的响应包含新的 status_meta

#### Scenario: GET 返回 status_meta
- **WHEN** 客户端 GET /api/pretrade/checks 或 /api/pretrade/checks/:id
- **THEN** 响应中每个 check 对象 SHALL 包含 status_meta 字段
