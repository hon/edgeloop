## Context

当前"同步详情"页面（`ExchangeDetail.tsx`）通过 `POST /api/v1/admin/sync/run` 触发同步，该端点是同步阻塞的——客户端发请求后等待后端完成同步才收到响应。这种方式有两个问题：

1. 用户无法看到同步过程的实时进展，页面只能显示"执行中…"
2. 对于长时间同步（如全量回填），用户无法判断是否卡死

同时，现有 UI 只提供了数据源下拉和全量回填 checkbox，缺少"同步模式"（增量/全量）、"数据种类"、"时间周期"等配置项，操作体验不完整。

后端已有 `SyncLogger` 类负责将日志写入文件系统，但日志文件是同步完成后才能查看的。

## Goals / Non-Goals

**Goals:**
- 重构同步操作面板 UI，提供数据源、同步模式、数据种类、时间周期四个下拉菜单和"开始同步"按钮
- 实现同步过程中的实时日志流式输出（tail -f 效果）
- 后端新增 SSE 端点，在同步执行过程中逐行推送日志
- 日志展示区块使用终端风格（深色背景、等宽字体）
- 同步完成后在日志末尾显示完成摘要（成功/失败、行数、耗时）

**Non-Goals:**
- 不修改同步引擎核心逻辑（`SyncManager.run()`）
- 不引入 WebSocket 或其他双向通信
- 不涉及同步状态管理的改动（`SyncStateManager`）
- 不改动现有 `POST /api/v1/admin/sync/run` 端点的行为
- 不引入依赖框架（如 d3、chart.js 等）

## Decisions

### 决策 1：SSE（Server-Sent Events）而非轮询

| 方案 | 优势 | 劣势 |
|------|------|------|
| **SSE（采用）** | 真正的实时推送；原生 `EventSource` 支持；浏览器自动重连；单向（服务端→客户端）正好匹配日志场景 | 需要后端新增端点；Fastify 原生支持 |
| 轮询（否决） | 无需改后端 | 延迟高；无效请求多；日志文件切换竞态条件 |

**理由**：同步过程是服务端驱动的长任务，客户端只需要被动接收日志行。SSE 在这种场景下是最高效的协议。Fastify 原生支持 SSE（`reply.raw.write`），无需额外依赖。

### 决策 2：通过 SyncManager 的回调机制捕获日志

当前 `SyncLogger` 将日志写入文件。为了同时在 SSE 中推送，采用**发布-订阅桥接模式**：

```
SyncLogger 写入文件 → 文件系统
SyncLogger 触发回调  → SSE 端点向前端推送
```

在 `SyncManager` 中增加可选的 `onLog` 回调参数。当 `SyncLogger.log()` 被调用时，如果 `onLog` 已设置，则调用它。SSE 端点创建时将 `res.write` 包装为回调传入。

**不采用**全局 EventEmitter 或中间件方案——显式回调注入更清晰、无副作用。

### 决策 3：时间周期从配置文件动态加载

时间周期下拉框的选项根据当前选中的数据源，通过 `GET /api/v1/admin/sync/config` 返回的配置中 `exchanges[exchange].intervals` 字段动态渲染。

### 决策 4：SSE 端点复用同步锁

SSE 端点与 `POST /api/v1/admin/sync/run` 共享同一把同步锁（`acquireLock`/`releaseLock`），保证同一时间只有一个同步在执行中，SSE 请求返回 409 时前端展示"已有同步在执行中"。

### 决策 5：前端使用 `fetch` + `ReadableStream` 而非 `EventSource`

`EventSource` 只支持 GET 请求且无法自定义请求头（如认证 token）。为了将同步参数（exchange, intervals, mode 等）通过请求体传递，采用 `fetch` + `ReadableStream` 消费 SSE 流。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|----------|
| 浏览器 SSE 连接超时（长时间同步） | SSR 端定期发送 `: keepalive\n\n` 注释行保持连接 |
| 前端内存溢出（日志量过大） | 日志区块设最大行数（默认 1000 行），超出后丢弃旧行 |
| 后端锁未释放导致同步卡死 | `run-stream` 端点使用 try/finally 保证 releaseLock() 执行；可设置超时兜底 |
| 用户刷新页面后当前日志丢失 | 日志文本保留在组件 state 中，刷新后需要重新同步；这是预期行为 |

## Data Flow

```
用户操作: 选择数据源 → 选择同步模式 → 选择数据种类 → 选择周期 → 点击"开始同步"
     │
     ▼
POST /api/v1/admin/sync/run-stream
Body: { exchange, mode, intervals }
     │
     ▼
SSE Response (text/event-stream):
  event: log
  data: [2026-06-14T10:30:01.000Z] 开始同步 OKX 1h...

  event: log
  data: [2026-06-14T10:30:02.000Z] BTC-USDT-SWAP → 插入 500 行

  ...

  event: complete
  data: {"status":"ok","totalRows":1500,"durationMs":45000}
     │
     ▼
前端: 按行追加到 <pre> 日志区块，自动滚动到最新行
```

## Component Tree

```
SyncDetail (ExchangeDetail.tsx)
├── SyncFormPanel (卡片 1)
│   ├── 数据源下拉    <select> — 从 fetchSyncSources 获取
│   ├── 同步模式下拉  <select> — "全量同步" / "增量同步"
│   ├── 数据种类下拉  <select> — 当前仅 "K线数据"
│   ├── 时间周期下拉  <select> — 从 sync config JSON 动态加载
│   └── 开始同步按钮  <button>
└── SyncLogPanel (卡片 2)
    ├── 标题: "同步日志"
    ├── <pre> 终端风格日志内容
    └── 状态行: "已完成 / 执行中… / 失败"
```
