# 股票扫描器规范

## 概述

股票扫描器是 trading-agents 的第一个应用层服务。它接收用户的扫描条件，从已有数据源（OKX、TickFlow）拉取 K 线数据，执行一组规则（AND 逻辑），返回所有条件全部满足的标的列表。

当前为 Phase 1——单体应用，所有逻辑在 `apps/scanner/` 内实现。后续版本再抽取为可复用的 Fastify plugin 包。

## 架构

```
apps/scanner/
  server/               ← 后端（Fastify 服务）
    index.ts              ← Fastify 服务入口
    scanner-routes.ts     ← POST /scan 路由
    scanner-service.ts    ← 核心编排：获取数据 → 执行规则 → 收集匹配
    rules/
      types.ts            ← ScanRule 接口定义
      index.ts            ← 规则注册表，合并导出所有规则
      ta/                 ← 技术指标类规则
        volume-spike.ts
        ma-cross.ts
      price-action/       ← 价格行为类规则
        breakout.ts
      smc/                ← SMC/机构订单流类规则（预留）
    types.ts              ← 请求/响应类型
  web/                  ← 前端（React + Vite）
    package.json
    vite.config.ts
    index.html
    src/
  package.json
  tsconfig.json
```

### 数据流

```
Client → POST /scan
  → scanner-routes 解析请求
  → scanner-service:
      1. 通过 DataSourcePlugin.fetchHistorical() 拉取每个 symbol 的 K 线
      2. 对每个 symbol，顺序执行所有规则（AND 逻辑）
      3. 汇总所有规则都通过的 symbol
  → 返回匹配列表
```

## API 设计

### POST /scan

```typescript
// 请求
interface ScanRequest {
  source: string                    // 数据源 ID: 'okx' | 'tickflow'
  symbols: string[]                 // 待扫描的交易对列表
  interval: string                  // K 线周期: '1m' | '5m' | '1h' | '1d'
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

### MVP 内置规则

Phase 1 包含以下 3 条规则（按类别分组），作为最小可用集：

**TA（技术指标）类：**

| ID | 名称 | 参数 | 逻辑 |
|----|------|------|------|
| `volume_spike` | 放量 | `threshold: number` | 最新 K 线成交量超过前 N 根均值的倍数 |
| `ma_cross` | 均线金叉 | `fast: number`, `slow: number` | 快线上穿慢线 |
| `rsi` | RSI 超买超卖 | `period: number`, `overbought: number`, `oversold: number`, `signal: string` | RSI 指标进入超买或超卖区域（详见 `specs/strategy-signal--scanner--rsi/spec.md`） |
| `macd` | MACD 交叉/柱线 | `fastPeriod: number`, `slowPeriod: number`, `signalPeriod: number`, `signal: string` | MACD 金叉/死叉或柱线方向变化（详见 `specs/strategy-signal--scanner--macd/spec.md`） |
| `bollinger` | 布林带突破 | `period: number`, `stdDev: number`, `signal: string` | 价格突破布林带上下轨或带宽收窄（详见 `specs/strategy-signal--scanner--bollinger/spec.md`） |
| `stochastic` | 随机指标 | `kPeriod: number`, `dPeriod: number`, `overbought: number`, `oversold: number`, `signal: string` | %K 超买超卖或 K/D 交叉（详见 `specs/strategy-signal--scanner--stochastic/spec.md`） |

**Price Action（价格行为）类：**

| ID | 名称 | 参数 | 逻辑 |
|----|------|------|------|
| `breakout` | 突破 | `lookback: number` | 最新收盘价突破过去 N 根 K 线最高点 |

### 规则扩展

后续新规则统一添加到 `rules/` 下对应分类目录中：

- `ta/` — RSI、MACD、布林带等指标规则
- `price-action/` — 吞没、Pin Bar、孕线等形态规则
- `smc/` — 订单块、流动性扫荡、FVG 等机构规则

每条规则一个独立文件，实现 `ScanRule` 接口即可自动接入扫描流程。

### 规则执行语义

- 所有规则之间是 **AND** 关系
- 一个 symbol 必须全部规则都返回非 null 才算匹配
- 规则按顺序执行，遇到不匹配则跳过该 symbol（短路优化）

## 依赖

```json
{
  "dependencies": {
    "fastify": "^5.x",
    "rxjs": "^7.8.0",
    "wickra": "^0.5.8",
    "@hon/trading-agents/market-data": "workspace:*",
    "@hon/trading-agents-types": "workspace:*"
  },
  "devDependencies": {
    "@types/node": "^22",
    "tsup": "^8",
    "typescript": "^5",
    "vitest": "^3"
  }
}
```

## Phase 1 范围（当前实现）

**包含：**
- Fastify 服务，监听端口，提供 `POST /scan`
- scanner-service 核心编排（数据拉取 → 规则执行）
- 7 条内置规则（volume_spike, ma_cross, rsi, macd, bollinger, stochastic, breakout）
- 单元测试覆盖核心逻辑

**不包含（后续 Phase 添加）：**
- CLI 入口
- Web 前端
- OR 条件 / 规则组合嵌套
- 规则持久化
- WebSocket 实时扫描
- 抽取为独立 plugin 包

## 测试策略

- `scanner-service.test.ts` — 使用 mock 数据源测试完整扫描流程
- `rules/*.test.ts` — 各规则独立测试边界情况
- 不引入真实数据源依赖（mock fetchHistorical 返回值）
