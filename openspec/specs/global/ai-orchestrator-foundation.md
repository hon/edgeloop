# 编排层基础设施与骨架建设（Phase 2.2 方式 B）

> 创建日期: 2026-06-14 | 状态: 草案
> 关联架构文档: `openspec/specs/global/architecture-overview.md`

---

## 0. 决策背景

### 0.1 原始顺序及其隐含假设

架构总览（`architecture-overview.md` §11）定义的 Phase 2 步骤顺序为：

```
2.1 (Agent Engine) → 2.2 (编排层) → 2.3 (trading-engine) → 2.4 (端到端集成)
> **实际执行**：Agent Engine 未作为独立模块建设，其规划能力（Continuous/One-shot 双模式、Indicator/Rule 分层）已在 `strategy-signal/strategy-runner` 中实现。后续讨论中 "Agent Engine" 的实际功能指向 `strategy-runner`。
```

这个顺序隐含的假设是：**编排层依赖下游工具全部就绪才能建设**，而 Strategy Runner（原计划名为 Agent Engine）是最先就绪的下游工具。

### 0.2 重新审视依赖关系

在实施前的评估中，我们逐项核查了 Phase 2.2 的前置条件：

| 维度 | 架构文档所述前置条件 | 实际依赖 | 是否阻塞 2.2 |
|------|---------------------|----------|-------------|
| strategy-signal 工具 | 下游工具接口定义完成 | `scan_market` 已由 Scanner 实现 ✅ | **不阻塞** |
| | | `get_signals`、`analyze_pattern` 需 Strategy Runner | 非扫描路由所需 |
| trading-engine 工具 | 下游工具接口定义完成 | `execute_order`、`get_position` 需 2.3 | 可用 **interface + stub** 先行 |
| gRPC 基础设施 | 隐含依赖 | proto 定义 + buf 配置 | **新增工作**，无论顺序都需完成 |

关键发现：
- **Phase 2.2 并不依赖 Phase 2.1。** 2.2 的前置条件是"下游工具接口定义完成"，而非"2.1 完成"（后者是 2.3 的前置条件）。
- 现有 Scanner 已提供 `scan_market` 能力，编排层的扫描路由可直接对接。
- trading-engine 的接口可以先用 proto 定义 + ToolDefinition + mock stub 先行占位，2.3 填真实实现。

### 0.3 交换顺序的合理性

基于以上分析，我们决定**将 Phase 2.2 提前到 Phase 2.1 之前实施**。理由：

1. **编排层是集成骨架** — 它定义了跨层调用的接口契约（ToolDefinition、gRPC proto、统一错误码），这些契约越早定下来，Strategy Runner 和 trading-engine 的实现就越有明确的实现目标
2. **避免循环等待** — 按照原始顺序，2.1 做完了没有编排层仍无法集成测试；2.2 做完了等 2.1 和 2.3 填实现即可
3. **基础设施复用** — gRPC/ToolDefinition/错误码是所有下游层共享的，先搭好可以减少后续开发的重复工作
4. **不影响端到端集成（2.4）** — 交换 1 和 2 后，2.4 的前置条件（2.1+2.2+2.3）的顺序从 `1→2→3` 变为 `2→1→3`，但最终 2.4 启动时三者均已完成，端到端集成测试不受影响

### 0.4 Scanner 集成方案的选择

确定 2.2 先行后，对 Scanner 的集成方式有三个子方案：

| 方案 | 做法 | 成本 |
|------|------|------|
| **方案 A** | Orchestrator 通过 **gRPC** 调用 Scanner（需改造 Scanner 增加 gRPC server） | 高 — 改造已稳定模块 |
| **方案 B（选定）** | Orchestrator 通过 **HTTP Client** 调用 Scanner 现有 API（`POST /scan` + `POST /api/scan-all` + `POST /api/scan-all/stream`）；trading-engine 用内存 stub | 低 — 零侵入 |
| **方案 C** | 抽取 `scanner-service.ts` 为公共包，Orchestrator 和 Scanner 共同 import | 中 — 需重构 Scanner |

选择方案 B 的理由：
- Scanner 的 HTTP 接口（`POST /scan`、`POST /api/scan-all`、`POST /api/scan-all/stream`）已在生产中使用并经过多轮迭代，稳定可靠
- 改造 Scanner 增加 gRPC server 会引入不必要的风险，且收益要到 Phase 3 才体现
- 接口契约先行（proto 定义 + TS 类型同步）与传输层分离——Phase 3 升级 gRPC 时无需改接口语义
- 这与架构文档 §6.1 的 Phase 2 → Phase 4 渐进升级策略一致：**先用普通代码跑通链路，再逐步升级**
- 渐进升级模式已记录在项目经验中（参见 `knowledge/lessons/lesson-index.md`），核心理念"不改已有接口，在标准契约上渐进增强"在此处同样适用

因此本文档标题中的"方式 B"即指：**Phase 2.2 提前、编排层骨架先行、Scanner 通过 HTTP Client 集成、trading-engine 用接口 stub 占位、gRPC 只做契约不做传输层。**

---

## 1. 目标

在**不依赖 Strategy Runner 集成 (Phase 2.1→3) 和 trading-engine 全功能 (Phase 2.3)** 的前提下，先搭建编排层骨架和共享基础设施：

1. 建立 gRPC 接口契约（protobuf 定义）——作为跨层调用的接口标准，Phase 2 用 in-process 实现，Phase 3 上真 gRPC
2. 落地 `ToolDefinition` 接口——架构文档 §6.3 设计的核心抽象代码化
3. 实现统一错误码体系——架构文档附录 A 的 `1xxxx~9xxxx` 按层编码
4. 初始化 `ai-orchestrator/server/` 包——Fastify 骨架 + 健康检查 + 遥测（复用 `shared/telemetry`，与 Scanner 的 `index.ts` 模式一致：`initialize()` + `setupTelemetry(app)`）
5. 对接现有 Scanner——Orchestrator 的 `POST /api/v1/scan` 路由通过 HTTP Client 调用 Scanner 的 `POST /scan` / `POST /api/scan-all` / `POST /api/scan-all/stream`
6. 定义 trading-engine 工具接口 stub——proto + ToolDefinition + mock，供 2.3 实现

---

## 2. 设计决策

### 决策 1：proto 做接口契约，Phase 2 先用 HTTP/内存传输

| 维度 | 决策 |
|------|------|
| **接口契约** | 用 protobuf 定义 Service 和 Message，作为接口标准。Phase 2 **手写匹配的 TS 接口**，不上 buf 代码生成管线（Phase 3 上真 gRPC 时再引入） |
| **传输层** | Scanner 调用走 HTTP Client（调用现有 Scanner API）；trading-engine 调用走内存 stub。**不做真正的 gRPC 通信** |
| **与架构文档的关系** | `architecture-overview.md` §6.1 描述 Phase 2 编排层"通过 gRPC 调用下游层的工具接口"，本文档选择 HTTP/stub 作为过渡方案。理由是：**(a)** 现有 Scanner 是 HTTP 服务且已稳定，强上 gRPC 需改造已稳定模块，引入风险；**(b)** proto 契约先行、传输层后上——ToolDefinition 和 proto 定义从 Day 1 按最终形态写，传输层替换不影响接口语义。此偏差已记录，待 Phase 2.2 实施完成后反馈到 `architecture-overview.md` 的 Phase 2 约束说明中（明确"gRPC 或 HTTP 均可，接口契约为准"） |
| **Phase 3 升级** | 引入 buf 代码生成管线；Scanner 侧加 gRPC server handler；Orchestrator 侧把 HTTP/stub 调用换成 `@grpc/grpc-js` client，接口不变 |

### 决策 2：按职责分包，pnpm workspace 管理

| 包 | 路径 | 职责 |
|---|------|------|
| `@hon/edgeloop-errors` | `src/shared/errors/` | 统一错误码 + 错误类，纯类型包 |
| `@hon/edgeloop-orchestrator` | `src/ai-orchestrator/server/` | Fastify 服务，依赖 `errors` 的类型 |

`shared/proto/` 在 Phase 2 仅作为 .proto 源文件目录，**不是独立的 pnpm 包**。其对应的 TypeScript 接口类型直接定义在 `shared/core-types/` 中扩展，或放在 `ai-orchestrator/server/` 内部。Phase 3 引入 buf 后，`shared/proto/` 升级为独立包（`buf generate` 产出 TS 类型）。

> 理由：Phase 2 没有真正的 gRPC 通信，proto 文件仅在代码审查时作为接口契约参考。为 .proto 文件建一个完整 pnpm 包的维护成本大于收益。

### 决策 3：ToolDefinition 放在 shared/core-types

`ToolDefinition` 是跨层接口，不归属任何一层。放在 `shared/core-types` 中导出，所有层共享。

---

## 3. 详细设计

### 3.1 ToolDefinition 接口

```typescript
// src/shared/core-types/src/tool-definition.ts

/**
 * JSON Schema 简化类型 — 描述工具参数的形状、精度和边界条件。
 * Phase 2 供人阅读，Phase 4 喂给 LLM function calling。
 */
export interface JSONSchema {
  type: 'object'
  properties?: Record<string, {
    type: string
    description?: string
    minimum?: number
    maximum?: number
    enum?: string[]
  }>
  required?: string[]
}

/** 工具定义 — 无论调用者是硬编码路由还是 LLM，走的都是同一套接口契约 */
export interface ToolDefinition {
  /** 工具名，如 'scan_market'、'execute_order' */
  name: string
  /** 自然语言描述。Phase 2 供人阅读，Phase 4 喂给 LLM */
  description: string
  /** 参数 JSON Schema，标注精度、步长等边界条件 */
  schema: JSONSchema
  /** 最小权限角色 */
  requiredRole: 'user' | 'analyst' | 'trader' | 'admin'
  /** 是否需要人工确认 */
  requiresConfirmation: boolean
}
```

### 3.2 统一错误码

```typescript
// src/shared/errors/src/error-codes.ts

/** 错误码定义 */
export interface ErrorCodeDef {
  code: number
  message: string
}

export const ErrorCodes = {
  // 1xxxx — market-interface
  MARKET_SOURCE_UNAVAILABLE:    { code: 10001, message: '行情源不可用' },
  MARKET_DATA_TIMEOUT:          { code: 10002, message: '行情数据获取超时' },

  // 2xxxx — strategy-signal
  STRATEGY_RULE_TIMEOUT:        { code: 20001, message: '规则执行超时' },
  STRATEGY_UNKNOWN_RULE:        { code: 20002, message: '未知规则类型' },

  // 3xxxx — trading-engine
  ENGINE_RISK_REJECTED:         { code: 30001, message: '风控拒绝' },
  ENGINE_ORDER_REJECTED:        { code: 30002, message: '订单被拒' },

  // 4xxxx — ai-orchestrator
  ORCHESTRATOR_LLM_TIMEOUT:     { code: 40001, message: 'LLM 超时' },
  ORCHESTRATOR_TOOL_NOT_FOUND:  { code: 40002, message: '工具未找到' },
  ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE: { code: 40003, message: '下游服务不可用' },
  ORCHESTRATOR_TIMEOUT:         { code: 40004, message: '编排请求超时' },

  // 5xxxx — data-storage
  STORAGE_QUERY_FAILED:         { code: 50001, message: '数据查询失败' },

  // 9xxxx — shared
  SHARED_PARAM_INVALID:         { code: 90001, message: '参数校验失败' },
  SHARED_AUTH_FAILED:           { code: 90002, message: '认证失败' },
} as const satisfies Record<string, ErrorCodeDef>
```

```typescript
// src/shared/errors/src/app-error.ts

/** 根据错误码查找默认消息 */
function defaultMessage(code: number): string {
  for (const def of Object.values(ErrorCodes)) {
    if (def.code === code) return def.message
  }
  return `未知错误 (code: ${code})`
}

export class AppError extends Error {
  constructor(
    public readonly code: number,
    message?: string,
    public readonly details?: unknown,
  ) {
    super(message ?? defaultMessage(code))
    this.name = 'AppError'
  }
}
```

> **使用方式：** 业务代码通过 `new AppError(ErrorCodes.SHARED_PARAM_INVALID.code, 'symbol 不能为空')` 抛出错误；Fastify error handler 捕获后序列化为 `{ code: number, message: string }` JSON 响应。Phase 4 的 AI Agent 根据 `code` 范围（`3xxxx` = 风控、`4xxxx` = 编排）决定重试或降级策略。

### 3.3 Protobuf 定义

```protobuf
// src/shared/proto/scan.proto
//
// 建模通用的 Scanner 扫描接口（覆盖 POST /scan 和 POST /api/scan-all 两种场景）。
// symbols 为空时表示全量扫描（对应 scan-all），非空时表示指定标的扫描（对应 /scan）。

syntax = "proto3";
package edgeloop.scanner;

message ScanRequest {
  string source = 1;
  repeated string symbols = 2; // 为空 → 全量扫描；非空 → 指定标的
  string interval = 3;
  int64 from = 4;
  int64 to = 5;
  repeated ScanRuleConfig rules = 6;
}

message ScanRuleConfig {
  string type = 1;
  bytes params = 2; // JSON bytes
}

message ScanResponse {
  repeated MatchedSymbol matched = 1;
}

message MatchedSymbol {
  string symbol = 1;
  string name = 2;
  string interval = 3;
  map<string, string> evidence = 4;
  bytes meta = 5; // JSON bytes，扩展字段（与 Scanner types.ts 的 meta?: Record<string, unknown> 对齐）
}

service Scanner {
  rpc Scan(ScanRequest) returns (ScanResponse);
}
```
> **命名约定：** proto 字段使用 snake_case（`order_id`），对应 TS 侧使用 camelCase（`orderId`）。Phase 2 手写映射，Phase 3 由 buf + `ts-proto` 插件自动生成。

```protobuf
// src/shared/proto/engine.proto

syntax = "proto3";
package edgeloop.engine;

message OrderRequest {
  string symbol = 1;
  string side = 2;   // 'buy' | 'sell'
  string type = 3;   // 'market' | 'limit'
  string quantity = 4; // decimal string
  optional string price = 5;
}

message OrderResponse {
  string order_id = 1;
  string status = 2;
  string filled_quantity = 3;
}

message PositionRequest {
  repeated string symbols = 1;
}

message Position {
  string symbol = 1;
  string quantity = 2;
  string avg_price = 3;
}

message PositionResponse {
  repeated Position positions = 1;
}

service TradingEngine {
  rpc ExecuteOrder(OrderRequest) returns (OrderResponse);
  rpc GetPositions(PositionRequest) returns (PositionResponse);
}
```

### 3.4 ai-orchestrator/server/ 路由设计

```typescript
// 路由表

// POST /health — 健康检查
// GET  /health — 健康检查（复用 shared/telemetry 的 Fastify 插件，自动注册 /metrics 端点）

// POST /api/v1/scan — 执行扫描（同步）
//   Body: { source, symbols?, interval?, from?, to?, rules }
//   → symbols 非空时：调 Scanner POST /scan（手动指定 symbols）
//   → symbols 为空时：调 Scanner POST /api/scan-all（自动发现全量标的）
//
// POST /api/v1/scan/stream — 流式扫描（SSE）
//   Body: { source, symbols?, interval?, from?, to?, rules }
//   → symbols 非空时：调 Scanner POST /scan（逐 symbol 流式推送）
//   → symbols 为空时：调 Scanner POST /api/scan-all/stream（全量流式）
//   → Orchestrator 作为 SSE 代理，透传 Scanner 的 SSE 事件流到客户端
//
// POST /api/v1/order — 执行交易（Phase 2.3 前返回 mock 响应）
//   Body: { symbol, side, type, quantity, price? }
//   → 调用 TradingEngine stub，响应中标注 "mock" 状态
//
// GET /api/v1/positions — 查询持仓（Phase 2.3 前返回空持仓）
//   Query: { symbols? }
//   → 调用 TradingEngine stub
```

**Scanner 的集成方式**（HTTP Client）：

由于现有 Scanner 是独立 Fastify 服务且已稳定运行，Orchestrator 通过 HTTP Client 调用其现有接口。Scanner 提供三类路由：

| Scanner 路由 | 用途 | Orchestrator 何时调用 |
|-------------|------|----------------------|
| `POST /scan` | 手动指定 symbols 扫描 | Orchestrator `/api/v1/scan` 且 `symbols` 非空 |
| `POST /api/scan-all` | 自动发现全量标的扫描 | Orchestrator `/api/v1/scan` 且 `symbols` 为空 |
| `POST /api/scan-all/stream` | 全量 SSE 流式扫描 | Orchestrator `/api/v1/scan/stream` 且 `symbols` 为空 |

> **注意：** Scanner 没有提供"手动指定 symbols + SSE 流式"的独立路由。当 Orchestrator 收到带 `symbols` 的流式扫描请求时，有两种实现方式：**(a)** 调 `POST /scan`（同步）后自己分片推送 SSE（适合少量 symbols）；**(b)** 调 `POST /api/scan-all/stream` 后在 Orchestrator 侧按 `symbols` 过滤（适合大量 symbols，但浪费 Scanner 计算）。一期实现采用方案 (a)，后续根据性能需求调整。

有两种子方案：

| 子方案 | 做法 | 评价 |
|--------|------|------|
| **B1-a（选定）** | Orchestrator 通过 HTTP Client 调 Scanner 现有 `POST /scan`、`POST /api/scan-all`、`POST /api/scan-all/stream` 接口 | 零侵入，Scanner 不需要任何改动 |
| **B1-b** | 把 `scanner-service.ts` 抽为独立包，Orchestrator 和 Scanner 共同 import | 需重构 Scanner，改动大 |

**选择 B1-a**：Scanner 的 HTTP 接口已经稳定（有完整的集成测试覆盖），Orchestrator 通过 HTTP Client 调用即可。gRPC 是接口契约层面的事情，不要求传输层统一。

**SSE 代理的生命周期管理：**

Orchestrator 作为 SSE 代理时，需处理以下场景：

1. **客户端断开** → 通过 `reply.raw.on('close')` 监听，释放对 Scanner 的 SSE 连接
2. **Scanner SSE 异常** → 转发 `event: error` 到客户端，优雅关闭流
3. **Orchestrator 自身重启** → 无状态路由，PM2 自动重启后客户端重连即可（与架构总览 §4.3 的 `< 10s` 恢复目标一致）

### 3.5 trading-engine stub

```typescript
// src/ai-orchestrator/server/src/stubs/trading-engine.ts

/**
 * Trading Engine Stub — Phase 2.3 前提供 mock 实现。
 * 接口签名与 proto 定义的 TradingEngine service 一致（proto snake_case → TS camelCase 映射见 README）。
 */
export const tradingEngineStub = {
  async executeOrder(params: {
    symbol: string
    side: 'buy' | 'sell'
    type: 'market' | 'limit'
    quantity: string
    price?: string
  }): Promise<{ orderId: string; status: string; filledQuantity: string }> {
    // TODO(#2.3): 替换为真实 TradingEngine 调用
    // 响应中 status 标注为 'mock_accepted'，Phase 2.3 替换为真实状态机状态
    return {
      orderId: `mock-${Date.now()}`,
      status: 'mock_accepted',
      filledQuantity: '0',
    }
  },

  async getPositions(symbols?: string[]): Promise<{ symbol: string; quantity: string; avgPrice: string }[]> {
    // TODO(#2.3): 替换为真实 TradingEngine 调用
    return []
  },
}
```

---

## 4. 目录结构变更

```
src/
├── shared/
│   ├── core-types/src/
│   │   └── tool-definition.ts          ← 新增：ToolDefinition 接口
│   ├── errors/                          ← 新增：统一错误码包
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── tsup.config.ts
│   │   └── src/
│   │       ├── index.ts
│   │       ├── error-codes.ts           ← 错误码常量 + ErrorCodeDef 类型
│   │       └── app-error.ts             ← AppError 类
│   └── proto/                           ← 新增：proto 接口契约（.proto 源文件，非 pnpm 包）
│       ├── scan.proto
│       └── engine.proto
│       # Phase 3 补充: buf.yaml, buf.gen.yaml → 独立包，自动生成 TS 类型
│
└── ai-orchestrator/
    └── server/                          ← 新增：编排层骨架
        ├── package.json
        ├── tsconfig.json
        ├── tsup.config.ts
        └── src/
            ├── index.ts                 ← Fastify 启动入口
            ├── routes/
            │   ├── health.ts
            │   ├── scan.ts              ← POST /api/v1/scan[/stream]
            │   └── engine.ts            ← POST /api/v1/order, GET /api/v1/positions
            ├── stubs/
            │   └── trading-engine.ts    ← 2.3 前的 mock 实现
            └── clients/
                └── scanner-client.ts    ← HTTP Client 调 Scanner
```

---

## 5. 风险与缓解

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| Scanner HTTP API 接口变化 | 低 | 中 | Scanner 路由已有测试覆盖；变更时 Orchestrator 同步更新 client |
| gRPC proto 与真实实现不匹配 | 中 | 低 | proto 定义与 ToolDefinition 对应；2.3 实现时验证契约一致性 |
| .proto 与手写 TS 类型不同步 | 中 | 中 | 代码审查时对比 proto 与 TS 类型；Phase 3 引入 buf 自动生成后解决 |
| 与架构文档预期不一致（非真 gRPC） | 低 | 中 | 本文档 §2 决策 1 中明确记录此偏差及 Phase 3 升级路径；Phase 2.2 完成后回写 `architecture-overview.md` 的 Phase 2 约束说明 |

## 6. OpenSpec 变更记录

| 字段 | 值 |
|------|-----|
| Change Name | `ai-orchestrator-foundation` |
| 类型 | 基础设施 + 功能开发 |
| 影响包 | `shared/core-types`, `shared/errors`(new), `shared/proto`(new), `ai-orchestrator/server`(new) |
| 前置依赖 | 无（不依赖任何未完成的 Phase） |
