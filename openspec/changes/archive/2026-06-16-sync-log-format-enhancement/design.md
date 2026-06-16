## Context

同步日志由 `SyncManager` 通过 `log()` 和 `logProgress()` 方法输出，经 `setupLogging()` 拦截 `console.log/error` 写入日志文件，同时通过 SSE 推送到 admin 前端。

当前 `log()` 和 `logProgress()` 使用 `new Date().toISOString()` 生成时间戳，格式为 `2026-06-15T15:31:25.226Z`。标的名称信息在 `PytdxAdapter.fetchSymbols()` 中已从 Python 子进程获取（含 `code` + `name`），但仅保存了 `code`，丢弃了 `name`。

`SyncSource` 接口的 `fetchSymbols()` 返回 `string[]`（仅代码），没有暴露名称信息的入口。

### 涉及文件

| 文件 | 角色 |
|------|------|
| `src/data-storage/sync-engine/src/sync-manager.ts` | 日志输出方 |
| `src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts` | PYTDX 数据源适配器，拥有 code→name 映射 |
| `src/data-storage/sync-engine/src/source/base.ts` | `SyncSource` 接口定义 |

## Goals / Non-Goals

**Goals:**

1. 同步日志时间戳格式改为 `YYYY-MM-DD HH:mm:ss`（精确到秒）
2. 同步日志中显示当前正在同步的标的名称+代码，如 `平安银行(000001)`
3. 向后兼容：已有的 `SyncSource` 实现不受影响（新增可选方法）
4. 所有日志输出（文件、SSE、终端）统一受益

**Non-Goals:**

- 不修改 admin 前端的日志显示逻辑（`SyncLogs.tsx` 直接显示原始日志文本，格式变更后自动生效）
- 不修改日志文件存储结构或命名规则
- 不对 OKX / TickFlow 数据源做名称映射（仅 PYTDX 拥有名称数据，或其他数据源后续按需添加）

## Decisions

### 决策 1：时间戳格式化函数

**方案**：在 `sync-manager.ts` 中添加 `formatLogTimestamp(date: Date): string` 工具函数，在 `log()` 和 `logProgress()` 中调用替换 `toISOString()`。

**替代方案**：使用第三方库（如 `dayjs`）。原因：格式需求简单（`YYYY-MM-DD HH:mm:ss`），无需额外依赖，手写函数更轻量。

```typescript
function formatLogTimestamp(date: Date): string {
  const Y = date.getFullYear()
  const M = String(date.getMonth() + 1).padStart(2, '0')
  const D = String(date.getDate()).padStart(2, '0')
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  const s = String(date.getSeconds()).padStart(2, '0')
  return `${Y}-${M}-${D} ${h}:${m}:${s}`
}
```

### 决策 2：标的名称获取方式

**方案**：在 `SyncSource` 接口中新增可选方法 `getSymbolName?(symbol: string): string | undefined`；在 `PytdxAdapter` 中实现该方法，返回中文名称。

**替代方案 A**：修改 `fetchSymbols()` 返回类型为 `{code: string; name: string}[]`。否决原因：破坏现有接口契约，影响所有 `SyncSource` 实现（OKX、TickFlow 等没有名称数据）。

**替代方案 B**：通过 `console.log` 在适配器内部输出名称。否决原因：日志格式不统一，`SyncManager` 失去对日志格式的控制。

### 决策 3：名称信息的存储时机

在 `PytdxAdapter.fetchSymbols()` 执行时，Python 子进程返回的 NDJSON 每行包含 `{code, name}`，在过滤后的同时将 `code → name` 存入 `Map<string, string>`。

```typescript
// PytdxAdapter 内新增
private symbolNames = new Map<string, string>()

// fetchSymbols() 中，过滤通过后：
this.symbolNames.set(sec.code, sec.name)
codeSet.add(sec.code)

// 新增方法
getSymbolName(symbol: string): string | undefined {
  return this.symbolNames.get(symbol)
}
```

### 决策 4：标的名称的日志插入位置

在 `sync-manager.ts` 的 `syncExchange` 方法中，每个标的开始同步时添加一条带名称的日志：

```
[2026-06-15 15:31:25] [PYTDX] 平安银行(000001) 1D → 开始同步
```

在 `syncExchangeBatch` 方法的批次日志中，显示当前批次包含的标的名称列表：

```
[2026-06-15 15:31:25] [PYTDX] 批次 1/10 | 标的 1-3/30 (平安银行, 万科A, 格力电器) | 已插 0 行
```

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| `formatLogTimestamp` 使用本地时区，日志时间与 UTC 可能混淆 | 日常运维场景（A 股交易时间）本地时区更直观；服务器通常设为中国时区 |
| 去掉毫秒精度（`226`）后无法精确排序同一秒内的日志 | 日志按行顺序写入文件，时间戳仅用于大致定位；高精度场景可使用文件偏移 |
| `getSymbolName()` 返回可选，部分数据源不提供 | 不提供的源日志格式不变，仅省略名称部分 |
