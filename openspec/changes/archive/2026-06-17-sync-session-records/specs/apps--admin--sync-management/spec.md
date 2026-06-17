# Admin 后台 — 同步会话管理 Delta Spec

> 基础 spec: `openspec/specs/apps--admin--sync-management/spec.md`
> 此文件仅包含本次变更的增量内容。

## ADDED Requirements

### Requirement: GET /api/v1/admin/sync/records 端点

系统 SHALL 提供 `GET /api/v1/admin/sync/records` 端点，返回 `sync.records.json` 中的所有同步会话记录。

端点 SHALL 通过 `requireAuth` 中间件进行 API Key 认证。

响应 SHALL 包含 `records` 数组（每条为 `SyncRecord`）和 `lastUpdated` 时间戳。

#### Scenario: 查询同步会话记录

- **WHEN** 客户端 GET `/api/v1/admin/sync/records`
- **THEN** 返回 HTTP 200，body 为 `{ records: [...], lastUpdated: "2026-06-17T10:30:00.000Z" }`

#### Scenario: 无记录时返回空数组

- **WHEN** `sync.records.json` 中的 `records` 为空
- **THEN** 返回 `{ records: [], lastUpdated: "..." }`

## MODIFIED Requirements

### Requirement: SyncSessionParams 接口定义

`SyncSessionParams` SHALL 新增 `dataType?: string` 字段，表示数据种类（如 `'kline'`）。该字段可选，后端处理时默认为 `'kline'`。

```typescript
interface SyncSessionParams {
  exchange?: string
  intervals?: string[]
  mode: 'full' | 'incremental'
  dataType?: string  // 新增
}
```

#### Scenario: 请求体包含 dataType

- **WHEN** 客户端 POST 到 `/admin/sync/run-stream` 的请求体包含 `dataType: 'kline'`
- **THEN** 后端将 `dataType` 存入 `currentSession.params`

#### Scenario: 请求体不含 dataType 时使用默认值

- **WHEN** 客户端 POST 的请求体不含 `dataType` 字段
- **THEN** 后端将 `params.dataType` 设为 `undefined`（与旧客户端兼容）
