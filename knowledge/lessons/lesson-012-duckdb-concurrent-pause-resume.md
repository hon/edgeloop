---
tags: [duckdb, concurrency, sync-engine, pause-resume, race-condition, index-corruption]
related: [src/ai-orchestrator/server/src/routes/admin.ts, src/data-storage/sync-engine/, src/data-storage/local-db/]
date: 2026-06-16
importance: critical
domain: [数据管道, 编排与AI]
---

# DuckDB pause/resume 竞态导致索引损坏

## 上下文

项目使用 DuckDB 作为本地 K 线数据存储（ADR-001 已记录：DuckDB 采用**单写入者模型**，不支持多连接并发写入）。编排层 `admin.ts` 对 SSE 流式同步实现了 pause/resume 机制：前端断开 SSE 连接 → linger 超时后自动 abort + 保存 checkpoint → 用户可点击"继续同步"恢复。

## 问题/现象

快速连续操作「继续同步」→「暂停同步」→「继续同步」后，DuckDB 数据库发生**不可恢复的索引损坏**：

```
Error: Invalid bitmask for FixedSizeAllocator
FATAL: database has been invalidated
```

此后所有对 `.duckdb` 文件的读写操作全部失败，数据库永久失效，必须删除重建。

## 根因分析

这是一个**异步清理与锁检查的时序竞态**问题：

```
时间线：
T1: 用户点击「暂停」
    → pause handler 执行 abortController.abort()
    → pause handler 保存 checkpoint
    → pause handler 把 session.state 改为 'paused'
    → pause handler 返回 HTTP 200
    
T2: 用户立即点击「继续同步」（此时 T1 的 run-stream handler 尚未完成 cleanup）
    → acquireLock() 仅检查 state === 'running'
    → state === 'paused' → 检查通过 ✓
    → 获取锁成功，创建新的 DuckDBWriter → 打开 kline.db ⚠️

T3: T1 的旧 run-stream handler 终于执行到 db.close()
    → 但此时 T2 已打开同一 .duckdb 文件
    → 两个 DuckDB 连接同时存在 → 索引损坏 💥
```

**根因链**：

1. `acquireLock()` 检查条件不完整 — 仅检查 `state === 'running'`，未检查旧 handler 是否仍在清理 DuckDB 连接
2. `SyncManager.run()` 是异步批处理（可能持续数分钟），pause handler 返回 200 时批处理仍在析构路径中
3. DuckDB 的单写入者约束在应用层没有防护 — 打开 `.duckdb` 文件时无互斥锁

## 结论/方案

### 修复

引入独立的 `cleaningUp` 标志位，与 `state` 解耦：

1. **`SyncSession.cleaningUp: boolean`** — 标记旧 run-stream handler 是否仍在执行清理（DuckDB close 等）
2. **`acquireLock()`** 增加检查：`currentSession.cleaningUp === true` 时拒绝新请求
3. **pause handler** 在返回前设置 `cleaningUp = true`
4. **run-stream handler** 在 `db.close()` 后设置 `cleaningUp = false`
5. **catch 块** 添加 `db.close()` 调用，防止异常路径资源泄漏（连接未关闭导致 `cleaningUp` 永久为 `true`）
6. **pause 后保留 session**（不调用 `releaseLock()`），维持 resume 能力

### 设计原则

- **资源清理状态应与业务状态分离**：`state === 'paused'` 仅表示"业务上暂停"，不代表"资源已安全释放"。`cleaningUp` 独立表达资源状态。
- **异常路径必须覆盖资源释放**：catch 块中遗漏 `db.close()` 会导致 `cleaningUp` 永久卡在 `true`，后续所有同步请求返回 409。

### 关键代码

```typescript
// acquireLock() — 增加 cleaningUp 检查
function acquireLock(params: SyncSessionParams): boolean {
  if (currentSession && (currentSession.state === 'running' || currentSession.cleaningUp)) return false
  // ...
}

// pause handler — 标记清理中
currentSession.cleaningUp = true

// run-stream handler — 完成后清除标记
db.close()
currentSession.cleaningUp = false

// catch 块 — 异常路径确保关闭
try { db.close() } catch { /* 忽略 */ }
currentSession.cleaningUp = false
```

## 相关参考

- [ADR-001 — DuckDB 单写入者约束](../decisions/ADR-001-duckdb-as-local-store.md)
- `src/ai-orchestrator/server/src/routes/admin.ts` — 同步管理路由（修复所在文件）
- `src/data-storage/local-db/` — DuckDB 连接管理
- [数据管道已知陷阱](../INDEX.md#领域数据管道-data-pipeline)
