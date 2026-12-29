# 多市场扫描器规范

## Purpose

Scanner 是 `services/` 共享服务层的第一个服务。它接收用户的扫描条件，通过 `ai-orchestrator` HTTP API 获取标的列表，通过 `strategy-runner` HTTP API 执行规则扫描（AND 逻辑），返回所有条件全部满足的标的列表。

Scanner 是**市场无关**的——通过 `source` 参数区分数据源（`okx`、`tickflow`、`pytdx` 等），自身不做任何市场假设。数字货币、A 股、外汇等市场共用同一个 Scanner 后端。

**包名**：`@hon/edgeloop-service-scanner`
**位置**：`src/services/scanner/`
**端口**：3000（Fastify）

详见 [系统架构总览 v8](../global/architecture-overview.md)。

## Requirements

### Requirement: 市场无关的扫描服务

Scanner SHALL 作为 `src/services/scanner/` 的 Fastify 服务运行在端口 3000，通过 `source` 参数区分数据源，不内置任何市场假设。标的列表 SHALL 通过 `ai-orchestrator` 的 `GET /api/v1/market/symbols?source=<source>` 获取，规则执行 SHALL 委托 `strategy-runner`。

#### Scenario: 扫描指定标的
- **WHEN** 客户端调用 `POST /scan` 传入 `source`、`symbols`、`interval`、`from`、`to` 和 `rules`
- **THEN** Scanner 委托 `strategy-runner` 执行规则并返回 `{ matched: MatchedSymbol[] }`

#### Scenario: 全市场扫描
- **WHEN** 客户端调用 `POST /api/scan-all` 或 `POST /api/scan-all/stream`
- **THEN** Scanner 通过 orchestrator 获取该 `source` 的全部标的并执行扫描，流式端点以 SSE 推送进度

### Requirement: 规则 AND 执行语义

Scanner SHALL 将请求中的规则视为 AND 条件：一个标的必须全部规则都返回非 null 才算匹配；规则按顺序执行，遇到不匹配即跳过该标的（短路优化）。

#### Scenario: 所有规则命中
- **WHEN** 某个标的对请求中所有规则都返回匹配摘要
- **THEN** 该标的出现在 `matched` 列表中，`evidence` 包含每条规则的匹配摘要

#### Scenario: 任一规则不匹配
- **WHEN** 某个标的任一规则返回 null
- **THEN** 该标的不出现在结果中

### Requirement: 规则元数据端点

Scanner SHALL 提供 `GET /api/rules` 返回所有已注册规则的类型、名称、参数元数据，供前端 RulePicker 渲染。

#### Scenario: 查询规则列表
- **WHEN** 客户端调用 `GET /api/rules`
- **THEN** 返回所有已注册规则的元数据

## 架构

```
services/scanner/
├── package.json             ← @hon/edgeloop-service-scanner
├── tsconfig.json
├── tsup.config.ts
├── vitest.config.ts
├── README.md
└── server/
    ├── index.ts              ← Fastify 服务入口（端口 3000）
    ├── scanner-routes.ts     ← POST /scan 路由（委托 Strategy Runner）
    ├── scanner-all-routes.ts ← POST /api/scan-all + /api/scan-all/stream
    ├── scanner-service.ts    ← 核心编排：委托 Runner 执行扫描
    ├── orchestrator-client.ts ← 通过 orchestrator HTTP API 获取标的列表
    ├── scanner-metadata-routes.ts ← GET /api/rules 元数据路由
    └── types.ts              ← 请求/响应类型
```

### 数据流

```
Client → POST /api/scan-all
  → scanner-all-routes 解析请求
  → orchestrator-client.getAvailableSymbols(source)  [HTTP → orchestrator]
       orchestrator 直接 SQL 查询 PG 表返回标的列表
  → scanner-service.performScan(symbols, rules)  [HTTP → Strategy Runner]
       Runner 通过 PgDataStore 拉取 K 线并执行规则
  → 返回匹配列表

Client → POST /scan
  → scanner-routes 解析请求
  → scanner-service.performScan(symbols, rules)  [HTTP → Strategy Runner]
  → 返回匹配列表
```

### 分层位置

```
apps/{market}/web/  →  orchestrator  →  services/scanner  →  strategy-runner  →  PgDataStore
      UI                 网关             业务编排              领域计算           数据访问
```

Scanner 位于 `services/` 层（共享服务），上层通过 orchestrator HTTP 代理调用，下层通过 HTTP 调用 strategy-runner。

### 关键变更

| 日期 | 变更 |
|------|------|
| 2026-06-23 | Scanner 从 `apps/scanner/` 迁移至 `services/scanner/`，包名变更为 `@hon/edgeloop-service-scanner`。代码零变更，仅物理移动。旧包名保留过渡别名（后续移除）|
| 2026-06-22 | 移除对 `@hon/edgeloop-market-data` 的直接依赖。标的列表从 `PgDataStore.getAvailableSymbols()` 改为 `GET /api/v1/market/symbols?source=<source>` |
| 2026-06-22 | 新增 `orchestrator-client.ts`：封装 HTTP 调用；新增 orchestrator 市场查询路由 |

## API 设计

### POST /scan

```typescript
// 请求
interface ScanRequest {
  source: string                    // 数据源 ID: 'okx' | 'tickflow' | 'pytdx' | ...
  symbols: string[]                 // 待扫描的交易对列表
  interval: string                  // K 线周期: '1m' | '5m' | '1h' | '1D'
  from: number                      // 起始时间戳 (Unix ms)
  to: number                        // 截止时间戳 (Unix ms)
  rules: ScanRuleConfig[]           // 规则列表（AND 条件）
}

interface ScanRuleConfig {
  type: string                       // 规则类型 ID
  params: Record<string, unknown>    // 规则参数
}

// 响应
interface ScanResponse {
  matched: MatchedSymbol[]
}

interface MatchedSymbol {
  symbol: string                     // 交易对，如 'OKX:BTC-USDT-SWAP'
  name: string                       // 标的名称
  interval: string                   // K 线周期
  evidence: Record<string, string>   // 每条规则的匹配摘要
  meta?: Record<string, unknown>     // 扩展字段（保持弹性）
}
```

### 服务端点

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/health` | 健康检查（返回 `{ status, timestamp }`） |
| `POST` | `/scan` | 扫描指定标的列表 |
| `POST` | `/api/scan-all` | 扫描全部标的（SSE 流式推送进度） |
| `POST` | `/api/scan-all/stream` | SSE 流式全市场扫描 |
| `GET` | `/api/rules` | 获取所有已注册规则的元数据 |

### 程序化使用

```ts
import { performScan } from '@hon/edgeloop-service-scanner'

const result = await performScan(undefined, {
  symbols: ['OKX:BTC-USDT-SWAP', 'OKX:ETH-USDT-SWAP'],
  interval: '1h',
  from: Date.now() - 86400000 * 7,
  to: Date.now(),
  rules: [{ type: 'volume_spike', params: { multiplier: 2 } }],
})
console.log(`匹配 ${result.matched.length} 个标的`)

// 获取全量标的列表需通过 ai-orchestrator API:
// GET /api/v1/market/symbols?source=OKX
```

## 规则系统

### ScanRule 接口

```typescript
interface ScanRule {
  id: string
  name: string
  description: string
  evaluate(candles: Candle[], params: Record<string, unknown>): string | null
  // 返回 null 表示不匹配，返回字符串为匹配摘要（填入 evidence）
}
```

### 内置规则

**TA（技术指标）类：**

| ID | 名称 | 参数 | 逻辑 |
|----|------|------|------|
| `volume_spike` | 放量 | `threshold: number` | 最新 K 线成交量超过前 N 根均值的倍数 |
| `ma_cross` | 均线金叉 | `fast: number`, `slow: number` | 快线上穿慢线 |
| `rsi` | RSI 超买超卖 | `period: number`, `overbought: number`, `oversold: number`, `signal: string` | RSI 指标进入超买或超卖区域 |
| `macd` | MACD 交叉/柱线 | `fastPeriod: number`, `slowPeriod: number`, `signalPeriod: number`, `signal: string` | MACD 金叉/死叉或柱线方向变化 |
| `bollinger` | 布林带突破 | `period: number`, `stdDev: number`, `signal: string` | 价格突破布林带上下轨或带宽收窄 |
| `stochastic` | 随机指标 | `kPeriod: number`, `dPeriod: number`, `overbought: number`, `oversold: number`, `signal: string` | %K 超买超卖或 K/D 交叉 |

**Price Action（价格行为）类：**

| ID | 名称 | 参数 | 逻辑 |
|----|------|------|------|
| `breakout` | 突破 | `lookback: number` | 最新收盘价突破过去 N 根 K 线最高点 |

### 规则执行语义

- 所有规则之间是 **AND** 关系
- 一个 symbol 必须全部规则都返回非 null 才算匹配
- 规则按顺序执行，遇到不匹配则跳过该 symbol（短路优化）

## 依赖

```json
{
  "dependencies": {
    "@fastify/static": "^9.1.3",
    "@hon/edgeloop-types": "workspace:*",
    "@hon/edgeloop-telemetry": "workspace:*",
    "dotenv": "^17.4.2",
    "fastify": "^5.3.2",
    "wickra": "^0.5.8"
  },
  "devDependencies": {
    "@types/node": "^22.19.20",
    "tsup": "^8.4.0",
    "typescript": "^6.0.0",
    "vitest": "^4.0.0"
  }
}
```

> Scanner 不直接依赖 `market-interface/`（已移除，2026-06-22）。标的列表通过 orchestrator HTTP API 获取，K 线数据由 Strategy Runner 内部通过 PgDataStore 查询。

## 当前范围

**已实现：**
- Fastify 服务，监听 3000 端口，提供 `POST /scan` + `/api/scan-all` + `/api/rules`
- scanner-service 核心编排（数据拉取 → 规则执行）
- 7 条内置规则
- OpenTelemetry 遥测（追踪、指标、`/metrics` 端点）
- 单元测试覆盖核心逻辑

**不包含（后续 Phase）：**
- Web 前端（属于 `apps/{market}/web/`）
- OR 条件 / 规则组合嵌套
- 规则持久化
- WebSocket 实时扫描

## 测试策略

- `scanner-service.test.ts` — 使用 mock 数据源测试完整扫描流程
- `scanner-routes.test.ts` — 路由层测试
- `scanner-metadata-routes.test.ts` — 元数据路由测试
- `scanner-all-routes.test.ts` — 全量扫描 + SSE 流测试
- 不引入真实数据源依赖（mock fetch 返回值）

## 关联文档

- [系统架构总览 v8](../global/architecture-overview.md)
- [多市场服务架构设计](../global/multi-market-service-architecture.md)（⛔ 已废弃，内容已合入架构总览）
