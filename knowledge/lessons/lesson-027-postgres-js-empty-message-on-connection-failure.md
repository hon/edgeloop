---
topic: "postgres-js-empty-error-message"
gotcha: "postgres.js 在 PG 不可达时（ECONNREFUSED）抛出的错误对象 message 可能为空字符串，直接透传给用户会导致不可操作的错误提示（如 '数据库查询失败: '）。必须在 error 处理层检查 Node.js 错误码并提供诊断性 fallback 消息。"
related_skills: []
domain: "orchestration-ai"
lesson_number: 27
created: 2026-06-25
updated: 2026-06-25
---

# postgres.js 连接失败时错误 message 为空

## 上下文

Orchestrator 的 `GET /api/v1/market/symbols` 路由通过 postgres.js 模板标签函数查询 `kline_crypto` 和 `kline_a` 表。当 PostgreSQL 容器未启动时，query 抛出异常，但 `error.message` 为空字符串。

## 症状

- Orchestrator 返回 500：`{"error":"数据库查询失败: "}`
- Scanner 透传：`Orchestrator 返回错误: 500 Internal Server Error`
- 前端显示：`❌ 数据源不可用: Orchestrator 返回错误: 500 Internal Server Error`
- 用户完全无法从错误信息判断根因（PG 未启动）

## 根因

postgres.js 在 TCP 连接被拒绝时（`ECONNREFUSED`），抛出的 Error 对象可能 `message` 属性为空字符串或仅含无意义字符。而在代码中：

```typescript
const message = error instanceof Error ? error.message : '查询失败'
```

当 `error.message` 为 `""` 时，falsy 检查失效（`""` 是 falsy 但 `instanceof Error` 分支先匹配），导致最终错误信息为空。

## 方案

1. **检查 Node.js 错误码**：`ECONNREFUSED`、`ENOTFOUND` 等标准错误码有明确语义，直接映射为可操作性提示
2. **空 message fallback**：当 message 为空或仅空白时，提供通用诊断提示
3. **错误信息传播链**：Orchestrator 返回的 JSON body 中的 `error` 字段应在 Scanner 端读取并透传，避免 Scanner 只展示 HTTP status code

### 实现

```typescript
function formatDbError(error: unknown): string {
  const err = error as NodeJS.ErrnoException
  if (err.code === 'ECONNREFUSED') {
    return `无法连接 PostgreSQL (${err.address}:${err.port})，请检查容器是否已启动`
  }
  if (err.code === 'ENOTFOUND') {
    return `无法解析 PostgreSQL 主机地址 (${err.hostname})`
  }
  if (err.message?.trim()) {
    return err.message
  }
  return '数据库连接或查询异常，请检查 PostgreSQL 是否正常运行'
}
```

## 适用场景

任何使用 postgres.js（或类似数据库驱动）的 HTTP 路由，在 try-catch 中格式化错误信息时，都应该检查 `message` 是否为空并提供 fallback，而非假设所有 Error 对象都有有意义的 message。

## 关联

- [postgres.js 多行 INSERT 超过 PG 参数上限](lesson-026-postgres-js-max-parameters-exceeded.md) — 同库的另一个非显而易见行为
