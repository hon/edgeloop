# 扫描实时进度展示规范

## 概述

当前扫描器在点击"开始扫描"后，用户只能看到按钮文字变化（"🚀 开始扫描" → "⏳ 扫描中..."），没有可视化的进度指示。当扫描大量标的时，用户无法判断系统是否仍在工作，导致"等待恐慌"。

本规范在现有扫描器基础上，新增基于 SSE（Server-Sent Events）的实时进度反馈，包括：
- 进度百分比进度条
- 已扫描数 / 总数
- 实时匹配计数
- 增量推送新匹配的标的

## 架构变更

```
Client                          Server
  │                               │
  │  POST /api/scan-all/stream    │
  │ ──────────────────────────>   │
  │      (source, rules)          │
  │                               │
  │  event: progress              │  ← 每个 symbol 扫描完后推送
  │ <──────────────────────────   │     { scanned, total, matched, percent }
  │                               │
  │  event: matched               │  ← 发现匹配时推送
  │ <──────────────────────────   │     { symbol, name, interval, evidence }
  │                               │
  │  event: complete              │  ← 所有 symbol 扫描完成
  │ <──────────────────────────   │     { matched: 总数 }
  │                               │
  │    ... 或 ...                 │
  │  event: error                 │  ← 出错时推送
  │ <──────────────────────────   │     { message }
```

**新增文件名（加粗），其余为现有文件：**

```
apps/scanner/server/
  scanner-all-routes.ts     ← 新增 POST /api/scan-all/stream 路由
  scanner-service.ts        ← 新增 performScanStreamed()
  types.ts                  ← 无变化（已有类型足够）
apps/scanner/web/src/
  api/scan.ts               ← 新增 scanAllStream()
  App.tsx                   ← 新增进度状态管理
  components/ScanResult.tsx ← 扫描态渲染进度条/计数
  types.ts                  ← 新增 SSE 事件类型
```

### 数据流

```
用户点击"开始扫描"
  → App.handleScan()
    → scanAllStream({ source, ruleType }, callbacks)
      → fetch POST /api/scan-all/stream
        → 读取 SSE 流
      → 每收到 progress 事件 → setScanned / setTotal / setMatchedCount
      → 每收到 matched 事件 → setNewMatched(newSymbol) (追加到列表)
      → 收到 complete 事件 → setScanning(false)
      → 收到 error 事件 → setError(message), setScanning(false)
```

## API 设计

### POST /api/scan-all/stream

新增端点，返回 `text/event-stream`。

**请求：**

```json
{
  "source": "tickflow",
  "rules": [{ "type": "rsi", "params": {} }],
  "interval": "1d",
  "from": 1700000000000,
  "to": 1730000000000
}
```

**响应：** SSE 流（`text/event-stream`）

**事件格式：**

```
event: progress
data: {"scanned":5,"total":100,"matched":2,"percent":5}

event: matched
data: {"symbol":"ALPACA:BTC/USD","name":"BTC/USD","interval":"1d","evidence":{"rsi":"触发信号"}}

event: complete
data: {"matched":15}

event: error
data: {"message":"数据源连接失败"}
```

**注意：** `event: complete` 和 `event: error` 互为互斥——服务端推送其中一个后立即关闭连接。

## 服务端设计

### scanner-service.ts  — 新增 `performScanStreamed()`

与现有的 `performScan()` 签名不同，`performScanStreamed()` 接受一个 `SSEEmitter` 回调接口，在每个 symbol 处理完后触发进度事件。

```typescript
interface ScanProgress {
  scanned: number
  total: number
  matched: number
  percent: number
}

interface SSEEmitter {
  onProgress(progress: ScanProgress): void
  onMatched(symbol: MatchedSymbol): void
}

export async function performScanStreamed(
  plugin: DataSourcePlugin,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
  emitter: SSEEmitter,
): Promise<void>
```

### scanner-all-routes.ts  — 新增路由

`POST /api/scan-all/stream` 路由：
1. 解析请求体
2. 设置响应头 `Content-Type: text/event-stream`
3. 调用 `getAvailableSymbols()` 获取标的列表
4. 调用 `performScanStreamed()` 传入 `SSEEmitter`
5. 在 `emitter` 回调中将事件写入响应流
6. 完成后关闭连接

## 前端设计

### types.ts — 新增类型

```typescript
/** SSE 进度事件 */
export interface ScanProgressEvent {
  scanned: number
  total: number
  matched: number
  percent: number
}

/** SSE 匹配事件 */
export type ScanMatchedEvent = MatchedSymbol

/** SSE 完成事件 */
export interface ScanCompleteEvent {
  matched: number
}

/** SSE 错误事件 */
export interface ScanErrorEvent {
  message: string
}
```

### api/scan.ts — 新增 `scanAllStream()`

```typescript
interface StreamCallbacks {
  onProgress: (progress: ScanProgressEvent) => void
  onMatched: (symbol: MatchedSymbol) => void
  onComplete: (result: ScanCompleteEvent) => void
  onError: (error: string) => void
}

export async function scanAllStream(
  options: { source: string; ruleType: string },
  callbacks: StreamCallbacks,
): Promise<void>
```

使用 `fetch` + `ReadableStream` 逐行读取 SSE 事件，解析 `event:` 和 `data:` 行，根据事件类型调用对应的回调。

### App.tsx — 新增状态

```typescript
const [total, setTotal] = useState(0)
const [scanned, setScanned] = useState(0)
const [matchedCount, setMatchedCount] = useState(0)
```

`handleScan()` 改为使用 `scanAllStream()`:

```
handleScan:
  setScanning(true), clear previous results
  scanAllStream({ source, ruleType }, {
    onProgress: ({ scanned, total, matched }) => {
      setScanned(scanned)
      setTotal(total)
      setMatchedCount(matched)
    },
    onMatched: (symbol) => setMatched(prev => [...prev, symbol]),
    onComplete: () => setScanning(false),
    onError: (message) => { setError(message); setScanning(false) },
  })
```

### ScanResult.tsx — 扫描态渲染

扫描中渲染：
```
┌─────────────────────────────────────┐
│  ═══════════════════════════░░░░░░░  │  ← 实心进度条（百分比计算宽度）
│  扫描进度: 15/100 (15%)  已匹配: 3   │
│  （实时匹配结果列表，逐条出现）         │
│  ├ ALPACA:BTC/USD  → 触发信号        │
│  ├ OKX:ETH/USDT    → 超买             │
│  └ ...                              │
└─────────────────────────────────────┘
```

## 错误处理

| 场景 | 行为 |
|------|------|
| 无可用数据源 | SSE error 事件，message="无可用数据源" |
| 流中断 | `onError` 回调，显示网络错误 |
| 扫描中间出错 | SSE error 事件 + 关闭流，已匹配结果保留 |
| 浏览器不支持 ReadableStream | 回退到标准 POST（不显示进度） |

## 测试策略

### 服务端
- `scanner-service.test.ts`：新增 `performScanStreamed` 测试，mock emitter，验证每次 symbol 处理后调用 `onProgress`
- `scanner-all-routes.test.ts`：新增 SSE 路由测试，验证事件流格式

### 前端
- `scan.test.ts`：新增 `scanAllStream` 测试，mock fetch 返回 SSE 流
- `ScanResult.test.tsx`：更新扫描态测试，验证进度条、计数、实时匹配列表
- `App.test.tsx`：更新集成测试，验证完整流程
