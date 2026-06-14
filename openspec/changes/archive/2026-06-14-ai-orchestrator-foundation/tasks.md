## 1. 创建 shared/errors 包

创建统一错误码包，包含错误码常量集和 AppError 错误类。

**文件清单：**
- `src/shared/errors/package.json`
- `src/shared/errors/tsconfig.json`
- `src/shared/errors/tsup.config.ts`
- `src/shared/errors/src/index.ts`
- `src/shared/errors/src/error-codes.ts`
- `src/shared/errors/src/app-error.ts`

**error-codes.ts** 参考设计文档 `openspec/specs/global/ai-orchestrator-foundation.md` §3.2 的代码示例。注意：
- `as const satisfies Record<string, ErrorCodeDef>` 确保类型安全
- 错误码范围：1xxxx market-interface、2xxxx strategy-signal、3xxxx trading-engine、4xxxx ai-orchestrator、5xxxx data-storage、9xxxx shared
- 包含 `ErrorCodeDef` 接口：`{ code: number, message: string }`

**app-error.ts** 参考设计文档中的 `AppError` 类：
- `defaultMessage(code)` 从 ErrorCodes 查找默认消息
- `name = 'AppError'` 便于 instanceof 判断

**package.json：**
```json
{
  "name": "@hon/trading-agents/errors",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": { "build": "tsup", "test": "vitest run" },
  "devDependencies": { "tsup": "^8.5.1", "typescript": "^6.0.3", "vitest": "^4.1.8" }
}
```

**验证命令：**
```bash
pnpm --filter @hon/trading-agents/errors build
node -e "require('./src/shared/errors/dist/index.js')"
```

## 2. 新增 ToolDefinition 接口到 shared/core-types

在 `shared/core-types/src/` 下新建 `tool-definition.ts`，导出 `JSONSchema` 和 `ToolDefinition` 接口。

参考设计文档 §3.1 的代码：
- `JSONSchema`：含 `type: 'object'`、`properties`（每个属性有 `type`、`description`、`minimum`、`maximum`、`enum`）、`required`
- `ToolDefinition`：`name`、`description`、`schema: JSONSchema`、`requiredRole`、`requiresConfirmation`

在 `shared/core-types/src/index.ts` 中补充导出。

**验证命令：**
```bash
pnpm --filter @hon/trading-agents-types build
```

## 3. 创建 shared/proto 目录与 .proto 文件

创建 `src/shared/proto/` 目录，编写两个 protobuf 接口契约文件。

**scan.proto** 参考设计文档 §3.3：
- `package trading_agents.scanner`
- `ScanRequest`：source、symbols（为空=全量）、interval、from、to、rules
- `ScanResponse`：matched
- `service Scanner`：rpc Scan

**engine.proto** 参考设计文档 §3.3：
- `package trading_agents.engine`
- `OrderRequest`：symbol、side、type、quantity、price
- `OrderResponse`：order_id、status、filled_quantity
- `PositionRequest`：symbols
- `Position`：symbol、quantity、avg_price
- `PositionResponse`：positions
- `service TradingEngine`：rpc ExecuteOrder、rpc GetPositions

这是一个纯文档性目录，不需要 package.json 等配置。Phase 3 引入 buf 后再升级。

## 4. 初始化 ai-orchestrator/server 包

创建编排层 Fastify 服务骨架。

**package.json：**
```json
{
  "name": "@hon/trading-agents/orchestrator",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": { "build": "tsup", "start": "node dist/index.js", "dev": "tsx src/index.ts", "test": "vitest run" },
  "dependencies": {
    "fastify": "^5.3.2",
    "@hon/trading-agents/telemetry": "workspace:*",
    "@hon/trading-agents/errors": "workspace:*"
  },
  "devDependencies": { "tsup": "^8.5.1", "typescript": "^6.0.3", "vitest": "^4.1.8", "tsx": "^4.0.0" }
}
```

**src/index.ts** 参考 Scanner `index.ts` 的模式：
```typescript
import Fastify from 'fastify'
import { initialize, setupTelemetry } from '@hon/trading-agents/telemetry'

async function main() {
  initialize({ serviceName: 'orchestrator' })
  const app = Fastify({ logger: true })
  setupTelemetry(app)
  
  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))
  
  // 路由注册（后续步骤添加）
  // await registerScannerRoutes(app)
  // await registerEngineRoutes(app)
  
  const PORT = Number(process.env.PORT) || 4000
  await app.listen({ port: PORT, host: '0.0.0.0' })
  app.log.info(`Orchestrator listening on port ${PORT}`)
}

main().catch(err => { console.error(err); process.exit(1) })
```

**验证命令：**
```bash
pnpm --filter @hon/trading-agents/orchestrator build
```

## 5. 实现 Scanner HTTP Client

创建 `src/ai-orchestrator/server/src/clients/scanner-client.ts`。

需要实现：
- `ScannerClient` 类或函数集合
- 配置 Scanner 基础 URL（通过环境变量 `SCANNER_URL`，默认 `http://localhost:3000`）
- `scan(request)` — 调 `POST /scan`
- `scanAll(request)` — 调 `POST /api/scan-all`
- `scanAllStream(request)` — 调 `POST /api/scan-all/stream`（返回 ReadableStream 或 AsyncIterable）

**使用原生 `fetch`**（Node 18+ 内置），不需要额外依赖。

**SSE 流式处理：**
使用 `fetch` 获取 Scanner 的 SSE 响应后，通过 `response.body.getReader()` 读取，重新包装为 Orchestrator 的 SSE 事件。

**参数映射：**
```typescript
// Scanner 的 ScanRequest 要求 symbols 非空
// Scanner 的 ScanAllRequest 中 symbols 可选（为空则自动发现全量）
// Orchestrator 统一接口：symbols 为空 → 全量，非空 → 指定标的
```

**验证命令：**
```bash
pnpm --filter @hon/trading-agents/orchestrator typecheck
```

## 6. 实现健康检查和扫描路由

**`src/routes/health.ts`**：
- GET `/health` — 返回 `{ status: 'ok', timestamp }`

**`src/routes/scan.ts`**：
- `POST /api/v1/scan` — 同步扫描，symbols 分派到 Scanner `/scan` 或 `/api/scan-all`
- `POST /api/v1/scan/stream` — SSE 流式扫描

**SSE 代理实现参考**（已有 Scanner `scanner-all-routes.ts` 中的 PassThrough + `text/event-stream` 模式）：
```typescript
// 使用 PassThrough 
const stream = new PassThrough()
reply.code(200)
  .header('Content-Type', 'text/event-stream')
  .header('Cache-Control', 'no-cache')

// 客户端断开处理
reply.raw.on('close', () => stream.destroy())
stream.on('error', () => stream.destroy())
```

**参数校验**：扫描请求缺少 `rules` 时返回 `400 { code: 90001, message: '缺少必填字段: rules' }`。

**Scanner 错误映射**：Scanner 返回非 2xx 时，映射为 `AppError(ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE)`。

**验证命令：**
```bash
pnpm --filter @hon/trading-agents/orchestrator build
```

## 7. 实现 trading-engine stub 和路由

**`src/stubs/trading-engine.ts`**：参考设计文档 §3.5 的代码
- `executeOrder(params)` → mock 响应含 `orderId: mock-${Date.now()}`、`status: 'mock_accepted'`
- `getPositions(symbols?)` → 返回 `[]`

**`src/routes/engine.ts`**：
- `POST /api/v1/order` → 调 stub.executeOrder，标注响应 `notice: 'mock'`
- `GET /api/v1/positions` → 调 stub.getPositions

**验证命令：**
```bash
pnpm --filter @hon/trading-agents/orchestrator build
```

## 8. 更新 workspace 和根配置

**`pnpm-workspace.yaml`**：添加 `src/ai-orchestrator/*`（已有 `src/shared/*` 会自动包含 `shared/errors/`，无需额外配置）

**根 `package.json`**：添加 orchestrator 启动脚本：
```json
"orchestrator": "pnpm orchestrator:start",
"orchestrator:start": "pm2 start ecosystem.config.js --only orchestrator && sleep 1 && pm2 logs orchestrator --lines 5 --nostream",
"orchestrator:stop": "pm2 stop orchestrator",
"orchestrator:build": "pnpm --filter @hon/trading-agents/orchestrator build"
```

**验证命令：**
```bash
pnpm install
pnpm -r build
```

## 9. 全局构建验证与自检

**自检清单：**
- [x] 新增的 3 个包构建通过（`orchestrator`、`errors`、`core-types`）；预存的 `market-interface/data` duckdb 类型错误不影响
- [x] 所有新导出的接口/函数/类有完整 TSDoc 注释
- [ ] 代码风格检查（`pnpm lint` — 因 biome 配置作用于全项目，暂未运行）
- [x] `proposal.md` 中列出的所有 6 个变更点已实现
- [x] `specs/` 中的每个需求/场景有对应实现
- [x] proto 文件无占位符内容
- [x] TypeScript 类型：proto 定义与 TS 接口对齐
