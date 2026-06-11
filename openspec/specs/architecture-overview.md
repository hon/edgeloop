# 系统架构总览

> 最后更新: 2026-06-11 | 版本: v3

## 核心理念

**用正确的技术栈解决特定的问题，AI 是系统的一等公民。**

| 语言 | 适用场景 |
|------|---------|
| **TypeScript** | Web 界面、编排层、数据抽象、I/O 密集型 |
| **Rust** | 性能关键、安全关键、高吞吐实时路径 |
| **Python** (未来) | 数据科学、回测研究、因子实验室、AI/ML 模型 |

## AI 原生设计原则

1. **AI 编排层** — 统一的 LLM 网关、Agent 运行时、工具注册表，所有 AI 交互集中管控
2. **工具化 (Toolification)** — 每一层将自身能力暴露为结构化的工具/函数，供 AI Agent 调用
3. **嵌入推理** — 各层可嵌入轻量 AI/ML 模型（如分类、异常检测），不依赖编排层
4. **策略路由器** — 确定性路径（如"RSI<30 买入"）编译为固定执行计划，不走 LLM，控制 token 消耗
5. **人机环 (Human-in-the-loop)** — 敏感操作（大额交易、风控修改）由 AI 生成待确认请求，人工确认后执行
6. **事件驱动** — 系统事件（成交、信号触发、风险告警）通过消息总线广播，AI Agent 可订阅

## 架构分层

```
┌─────────────────────────────────────────────────────────────────────┐
│  apps / 应用层                                                      │
│  面向用户的交互应用，AI 驱动对话式操作入口                           │
│  Tech: TypeScript / Python                                          │
│  AI: 对话 Agent (Chat UI → AI Orchestrator)                        │
│  每个 app 有独立的 server/ (BFF) + ai/ (工具定义 + Prompt 模板)      │
├─────────────────────────────────────────────────────────────────────┤
│  ai-orchestrator / AI 编排层                                        │
│  系统智能中枢，理解意图、分解任务、跨层调度                          │
│  Tech: TypeScript / Python                                          │
│  核心: LLM 网关 · Agent 运行时 · 工具注册表 · 策略路由器 · 记忆管理 │
├─────────────────────────────────────────────────────────────────────┤
│  strategy-signal / 策略与信号层                                     │
│  策略编排与信号生成，计算热点下沉为 Rust napi 模块                   │
│  Tech: TypeScript + Rust (napi-rs)                                  │
│  AI: 策略优化 Agent · 模式识别 (嵌入推理)                          │
├─────────────────────────────────────────────────────────────────────┤
│  trading-engine / 核心交易引擎                                      │
│  性能 + 安全双重要求，Rust 主战场                                   │
│  Tech: Rust (napi-rs + 独立进程)                                    │
│  AI: 风控 Agent · 执行优化 (嵌入推理)                              │
├─────────────────────────────────────────────────────────────────────┤
│  market-interface / 接口与市场层                                    │
│  抽象层 TS 灵活，高吞吐实时行情走 Rust 独立进程                      │
│  Tech: TypeScript + Rust (独立进程)                                 │
│  AI: 异常检测 · 行情模式识别 (嵌入推理)                            │
├─────────────────────────────────────────────────────────────────────┤
│  data-storage / 数据同步与存储层                                    │
│  I/O 密集型，少量 CPU 计算                                          │
│  Tech: TypeScript                                                   │
└─────────────────────────────────────────────────────────────────────┘
```

shared (跨层共享): TypeScript 类型 + gRPC protobuf 定义，所有层的基石

## 目录结构

```
trading-agents/
├── src/                              # 所有源代码
│   ├── apps/                         # 应用层 (面向用户的应用)
│   │   ├── dashboard/web/            # Scanner 仪表盘 (现有)
│   │   ├── chart/                    # 未来: 交易图表终端
│   │   ├── notebook/                 # 未来: Python Jupyter
│   │   └── alerting/                 # 未来: 告警系统
│   │
│   ├── ai-orchestrator/              # AI 编排层
│   │   ├── llm-gateway/              # LLM 连接管理
│   │   ├── agent-runtime/            # Agent 思考→规划→执行循环
│   │   ├── tool-registry/            # 工具注册表
│   │   ├── strategy-router/          # 确定性路径编译器
│   │   ├── memory-store/             # 记忆管理
│   │   ├── auth/                     # 权限控制
│   │   └── audit/                    # 审计日志
│   │
│   ├── strategy-signal/              # 策略与信号层
│   │   ├── scanner/                  # Scanner 后端服务 (现有)
│   │   ├── rules/                    # 7 条内置扫描规则 (现有)
│   │   ├── agent-engine/             # Rust napi-rs 决策引擎
│   │   └── backtester/               # 未来: 回测引擎
│   │
│   ├── trading-engine/               # 核心交易引擎
│   │   ├── agents/                   # TS 编排层 (薄壳)
│   │   ├── broker-gateway/           # Rust 独立进程
│   │   ├── risk-core/                # Rust napi-rs 风控
│   │   └── process-manager/          # 进程看护
│   │
│   ├── market-interface/             # 接口与市场层
│   │   ├── data/                     # 市场数据抽象层 (现有)
│   │   ├── plugins/                  # 数据源插件 (现有)
│   │   ├── ws-subscription/          # Rust 独立进程
│   │   └── simulator/                # 未来: 仿真撮合
│   │
│   ├── data-storage/                 # 数据同步与存储层
│   │   ├── sync-engine/              # 历史数据同步引擎 (现有)
│   │   ├── local-db/                 # 本地数据库封装 (现有)
│   │   └── data-api/                 # 未来: 历史数据 API
│   │
│   └── shared/                       # 跨层共享
│       ├── core-types/               # TS 共享类型 (现有)
│       ├── proto/                    # gRPC .proto 定义
│       └── utils/                    # 工具函数
│
├── openspec/                         # 设计规范
├── docs/                             # 文档
├── data/                             # 运行时数据
├── .opencode/                        # opencode 配置
├── package.json                      # 项目配置
├── pnpm-workspace.yaml
├── tsconfig.json
└── .gitignore
    ├── core-types/                   # TS 共享类型 (现有)
    ├── proto/                        # 通用 gRPC .proto 定义
    │   ├── common/                   #   公共消息类型
    │   ├── market/                   #   行情服务
    │   ├── engine/                   #   交易引擎
    │   └── ai/                       #   AI 编排层
    ├── errors/                       # 统一错误码体系
    ├── telemetry/                    # OpenTelemetry 配置 (trace_id 传递)
    └── utils/                        # 工具函数
```

## 依赖规则

### 静态依赖（编译期）

```
apps → ai-orchestrator → strategy-signal → trading-engine → market-interface
                                                             ↘→ data-storage
```

- 上层可以 import 下层的类型和接口
- **下层不能 import 上层的任何代码**
- `ai-orchestrator` 可调用所有层暴露的工具
- `shared/` 被所有层引用，不能引用任何业务层

### 动态通信（运行时）

```
                                    ┌─ ── ── ── ── ─┐
                                     异步事件 (消息总线)
 apps ──────────→ ai-orchestrator     Kafka / NATS
      │               │   │          └─ ── ── ── ── ─┘
      │    工具调用    │   │                │
      │  (gRPC/napi)  │   └────────────────┼──────────────┐
      ▼               ▼                    ▼              ▼
 ┌──────────┐   ┌──────────┐        ┌──────────┐   ┌──────────┐
 │strategy  │   │trading   │        │market    │   │data      │
 │tools     │   │engine    │        │interface │   │storage   │
 │          │   │tools     │        │tools     │   │tools     │
 └──────────┘   └──────────┘        └──────────┘   └──────────┘
```

引擎执行结果（成交回报、风控告警）需要回传给策略层时，**不走反向依赖**：

```
trading-engine ──(消息总线/Kafka/NATS)──→ strategy-signal
                ↑ 异步事件，不破坏编译期方向
```

AI Orchestrator 也可订阅这些事件，主动介入（如风控触发时 AI 评估是否需要人工确认）：

```
trading-engine ──(风控告警事件)──→ ai-orchestrator ──→ apps
                                                           (推送通知给用户)
```

---

## 跨语言调用策略

### 方案选择

| 方式 | 适用场景 | 延迟 | 隔离性 | 实现成本 |
|------|---------|------|--------|---------|
| **napi-rs 内嵌** | 频繁调用 + 计算密集热路径 | 纳秒级 | 差 (同进程) | 中 |
| **独立进程 (gRPC)** | 长连接 + 隔离需求 | 毫秒级 | 好 | 中高 |

### napi-rs 边界条件（硬性规范）

Rust 通过 napi 被 TS 调用时，如果 Rust 内部 `panic` 会导致**整个 Node 进程崩溃**。这是不可接受的生产事故。

**规范：**

1. **所有导出函数必须 `catch_unwind`**，将 panic 转换为 `Result<T, Error>` 返回给 TS 层
2. TS 侧调用 napi 函数时必须包裹 `try/catch`，收到错误后走降级逻辑
3. 使用 `napi-rs` 的 `tokio_rt` 特性，将耗时计算 `spawn` 到 tokio 线程池，返回 `Promise`，避免阻塞 JS 主线程

```rust
// ✅ 正确的做法
#[napi]
fn compute_risk(params: RiskParams) -> Result<RiskResult> {
    std::panic::catch_unwind(|| {
        // 实际计算
    })
    .map_err(|_| napi::Error::from_reason("内部计算异常"))
}
```

### 独立进程的健康管理

所有 Rust 独立进程（`ws-subscription`、`broker-gateway`、`simulator`）需要配套进程管理：

| 阶段 | 方案 |
|------|------|
| 开发/小规模 | PM2 ecosystem.config.js 配置 `--restart-delay` + `max_restarts` |
| 生产/容器化 | K8s sidecar 模式，liveness probe + readiness probe |

**`trading-engine/process-manager/`** 负责：
- 启动/停止/重启 Rust 子进程
- 监控进程健康状态 (心跳检测)
- 断线重连：进程重启后自动重建 gRPC 连接和 WebSocket 订阅

### gRPC 连接管理

- 使用连接池（每个目标进程维护 2-4 个 gRPC 长连接）
- 设置 `deadline` 超时（默认 5s，批量操作可放宽）
- 指数退避重试（同 `market-data` 的 `withRetry` 模式）

---

## 通信协议职责边界

### gRPC vs 消息总线

| 维度 | gRPC (请求-响应) | 消息总线 (异步事件) |
|------|-----------------|-------------------|
| 模式 | 同步/单向流 | 发布/订阅 |
| 典型用途 | 工具调用、查询、指令执行 | 行情推送、成交确认、风控告警 |
| 可靠性 | 超时 + 重试 | 按事件级别分级 |
| 延迟 | 毫秒级 | 亚毫秒~毫秒 |

**原则：**

- 需要**返回值**的 → gRPC
- 需要**广播**的 → 消息总线
- AI Agent 的工具调用 → gRPC
- 工具执行结果的通知 → 消息总线

### 消息可靠性分级

| 级别 | 事件类型 | 保证 | 方案 |
|------|---------|------|------|
| L0 | 普通行情推送 | at-most-once | NATS 默认 / Kafka 低持久化 |
| L1 | 信号触发、UI 更新 | at-least-once | NATS JetStream / Kafka，消费端幂等 |
| L2 | 成交回报、订单状态变更 | at-least-once + 幂等 | NATS JetStream + 业务去重 ID |
| L3 | 风控告警、资金变动 | exactly-once | 消息总线 + 数据库版本号 + 两阶段确认 |

### Schema 管理

- 所有跨进程消息必须使用 `shared/proto/` 中定义的 protobuf 格式
- 各层不得自行定义 JSON 格式的事件结构
- 引入 `buf` 工具管理 protobuf 的向后兼容性检查

---

## 安全与权限控制

### 最小权限原则

AI Agent 运行在特定角色下，只能访问其角色允许的工具：

```
scanner_agent  →  strategy-signal 工具  ✅
scanner_agent  →  trading-engine/execute_order  ❌
```

工具注册表中的每个工具标注所需角色：

```typescript
interface ToolDefinition {
  name: string
  description: string
  schema: JSONSchema
  requiredRole: 'user' | 'analyst' | 'trader' | 'admin'
  requiresConfirmation: boolean   // 是否需要人工确认
}
```

权限 Token 通过 JWT 或 mTLS 在 gRPC metadata 中传递。

### 人机环确认 (Human-in-the-loop)

**敏感操作清单：**

- 执行交易（超过阈值金额）
- 修改风控参数
- 部署/修改策略
- 修改资金划转

**流程：**

```
AI Agent 生成指令
       │
       ▼
   requiresConfirmation = true?
       │           │
      否          是
       │           │
       ▼           ▼
   直接执行   推送待确认请求 → apps (Dashboard/Chart)
                                   │
                              用户点击"确认"或"拒绝"
                                   │
                              回调 ai-orchestrator
                                   │
                              执行 or 取消 + 记录原因
```

### 审计日志

- 所有工具调用（尤其是交易类）写入不可变审计日志
- 审计日志存储到 `data-storage` 专用表（DuckDB 或 SQLite）
- 记录字段：`trace_id`、`agent_id`、`工具名`、`请求参数`、`结果`、`时间戳`
- 支持事后回溯："某个 AI Agent 在什么时间调用了什么工具"

---

## 各层工具化接口

每一层需要暴露给 AI Orchestrator 的工具定义（示例）：

| 层 | 工具 | 用途 | 批量 |
|----|------|------|------|
| **strategy-signal** | `scan_market(symbols[], rules)` | 执行规则扫描 | ✅ 批量 |
| | `get_signals(symbol, interval)` | 查询当前信号 | ⬜ 单标的 |
| | `analyze_pattern(symbol, pattern_type)` | 技术形态识别 | ⬜ 单标的 |
| **trading-engine** | `execute_order(symbol, side, qty, params)` | 执行交易 | ⬜ 需校验 |
| | `get_position(symbol)` | 查询持仓 | ✅ 批量 |
| | `get_risk_metrics(portfolio_id)` | 风控指标 | ✅ 批量 |
| **market-interface** | `get_market_data(symbols[], interval)` | 获取行情数据 | ✅ 批量 |
| | `subscribe(symbol, channel)` | 订阅实时行情 | ✅ 批量 |
| **data-storage** | `query_history(symbols[], interval, range)` | 查询历史数据 | ✅ 批量 |
| **ai-orchestrator** | `agent_chat(message, context)` | LLM 对话 | — |
| | `delegate_task(task_desc, tools)` | 子 Agent 委派 | — |

**工具设计原则：**
- 所有热点接口必须支持批量 symbol 输入，内部用 Rust 向量化计算
- 工具返回统一错误码（见 `shared/errors/`），方便 AI Agent 理解并重试或降级
- Schema 描述用自然语言写清楚边界条件（如 `qty` 的最小步长、精度要求），让 LLM 更准确生成参数

---

## AI 编排层详细设计

### LLM 网关 (llm-gateway)

- 支持多模型后端：OpenAI、Claude、本地模型 (ollama/vLLM)
- 统一的 Prompt 模板管理和上下文窗口管理
- 模型切换/降级策略（主模型不可用时自动回退）

### Agent 运行时 (agent-runtime)

执行 `思考 → 规划 → 调用工具 → 观察结果 → 继续或结束` 循环：

```
用户: "监控 BTC RSI < 30 时买入 0.01 BTC"

1. 策略路由器判断：这是确定性路径 → 不经过 LLM，直接编译为固定流程
   ├─ market.subscribe("BTC/USD", "1m")
   ├─ strategy.analyze_pattern("BTC/USD", "RSI")
   └─ 条件触发 → engine.execute_order(...) [需人工确认]
```

```
用户: "分析过去一周 BTC 的走势并给出建议"

1. LLM 理解意图 → 需要深层分析 → 走完整 Agent 循环
2. 调用 data.query_history("BTC/USD", "1d", "7d")
3. 调用 strategy.scan_market(["BTC/USD"], ["rsi", "macd"])
4. LLM 综合数据生成分析报告
5. 返回给用户
```

### 策略路由器 (strategy-router)

- 接收用户的意图，判断是否为确定性路径
- 确定性路径示例：
  - "当 RSI<30 时买入" → 参数化条件 + 执行动作
  - "每日 9:30 扫描 A 股放量" → 定时任务 + 固定规则
- 非确定性路径（需 LLM 理解上下文）：
  - "分析最近的走势有什么异常"
  - "对比 BTC 和 ETH 哪个更适合做波段"
- 路由器本身可以是一个轻量分类模型或关键词匹配

### 工具注册表 (tool-registry)

- 每个工具包含：名称、描述、参数 Schema (JSON Schema)、返回类型、所需角色、是否需要确认
- 初期采用 **声明式注册**（配置文件 + 代码生成），各层启动时加载工具定义文件
- 后续可升级为运行时自动发现（各层通过 gRPC 向注册表注册）
- 工具 Schema 的兼容性通过 **契约测试** 保证

### 记忆管理 (memory-store)

分层策略：

| 类型 | 范围 | 存储 | 容量控制 |
|------|------|------|---------|
| 短期记忆 | 当前对话轮次 | 内存 | 保留最近 N 轮 |
| 总结式记忆 | 已结束的对话 | LLM 压缩后的摘要 | 每隔 N 轮压缩一次 |
| 关键事件 | 交易决策、风控事件 | 持久化 (DuckDB) | 按时间范围保留 |

初期先实现短期 + 关键事件持久化，总结式记忆和向量检索后续按需添加。

---

## 性能设计原则

### 热点预测

| 热点 | 位置 | 原因 |
|------|------|------|
| 行情处理管道 | `market-interface/ws-subscription` | 每秒数千条 tick |
| 信号扫描 | `strategy-signal/agent-engine` | 数百个 symbol 全量扫描 |
| 风控计算 | `trading-engine/risk-core` | 每次下单前同步检查 |
| 工具调用 | `ai-orchestrator` → 各层 | AI Agent 高频查询 |

### 优化方向

1. **批量接口优先**：所有热点接口（`scan_market`、`get_market_data`、`query_history`）必须支持批量 symbol 输入，Rust 层向量化计算
2. **异步非阻塞 napi**：使用 `napi-rs` 的 `tokio_rt` 特性，耗时计算抛到 tokio 线程池，返回 JS Promise
3. **行情零拷贝**：Rust 独立进程 `ws-subscription` 收到二进制数据后，通过共享内存传递给 `market-interface`，避免多次序列化
4. **避免过早优化**：`agent-engine` 决策逻辑可先保持 TS 实现，待性能瓶颈暴露后再用 Rust 重写

---

## 可观测性

### 分布式追踪 (OpenTelemetry)

- 每个工具调用生成 `trace_id`
- 通过 gRPC metadata 或消息头跨进程/跨语言传递
- 使用 Jaeger 或 Grafana Tempo 串联 TS + Rust 的完整调用链

```
[apps] ──trace_id──→ [ai-orchestrator] ──trace_id──→ [trading-engine]
                                                            │
                                                    [risk-core] (Rust)
                                                    trace_id 延续
```

### 指标暴露

| 组件 | 指标 | 工具 |
|------|------|------|
| TS 服务 | 请求延时、错误数、队列长度 | `prom-client` |
| Rust 进程 | 内存、CPU、goroutine、调用延时 | `prometheus` crate |
| gRPC 调用 | 延时分布、错误率、重试次数 | 拦截器自动采集 |
| 消息总线 | 积压、消费速率 | NATS/Kafka 内置 metrics |

统一聚合到 Prometheus + Grafana。

### 审计日志

所有 AI 工具调用记录到 `data-storage` 的不可变审计表，字段：
- `trace_id`: 全局追踪 ID
- `agent_id`: 调用者身份
- `tool`: 工具名
- `params`: 请求参数 (JSON)
- `result`: 执行结果 (JSON)
- `timestamp`: 时间戳

---

## 语言与工具链

| 工具 | 管理范围 |
|------|---------|
| `pnpm` + `pnpm-workspace.yaml` | 所有 TypeScript/Node 包 |
| `cargo` workspace | 所有 Rust crate |
| `buf` | protobuf 管理和兼容性检查 |
| `poetry` / `uv` (未来) | 所有 Python 包 |

三种包管理器互不冲突，同一目录下可以存在 `package.json` + `Cargo.toml`。

---

## 项目当前状态

| 层级 | 现有功能 | 状态 |
|------|---------|------|
| apps | Dashboard + Chart | ✅ 部分已实现 |
| ai-orchestrator | — | ⬜ 待建设 |
| strategy-signal | Scanner server + 7条规则 | ✅ 已实现 |
| strategy-signal | Agent Engine (决策引擎) | ⬜ 计划中 |
| trading-engine | agents / broker / risk 核心 | ⬜ 计划中 |
| market-interface | market-data 抽象 + 插件 | ✅ 已实现 |
| market-interface | ws-subscription (实时行情) | 🟡 接口预留 |
| data-storage | sync-engine + local-db | ✅ 已实现 |
| shared | core-types (类型定义) | ✅ 已实现 |
| shared | telemetry (可观测性基础设施) | ✅ 已实现 |

---

## 迁移路线

### Phase 1 — 目录重构 + 基础设施 ✅ 完成

- ✅ 新建分层目录结构（`apps/`、`ai-orchestrator/`、`strategy-signal/` 等）
- ✅ 将现有包 `git mv` 到对应层级，保留文件历史
- ✅ 更新 `pnpm-workspace.yaml`、tsconfig paths、import 路径
- ✅ 构建 OpenTelemetry 基础设施（`src/shared/telemetry/`），含追踪、指标、Fastify 插件
- ✅ 将 telemetry 集成到 Scanner 服务（启动初始化 + Fastify 钩子 + `/metrics` 端点）
- ✅ 全量测试通过后合入 `main` 分支

> 实际开发主分支为 `main`，不再使用 `refactor/architecture` 分支。

### Phase 2 — 核心交易链路 (TS 优先)

先跑通最小端到端链路，再用真实热点数据指导 Rust 化。

| 步骤 | 内容 | 交付物 | 前置条件 |
|------|------|--------|---------|
| 1 | **Agent Engine TS 原型** — 策略注册、决策执行、信号转指令 | `strategy-signal/agent-engine/` | scanner rules 就绪 |
| 2 | **trading-engine 骨架** — TS agents 编排 + paper broker + 基础风控检查 | `trading-engine/agents/` + `trading-engine/broker-gateway/` (TS) | Phase 2.1 |
| 3 | **端到端集成** — Scanner → Agent Engine → Paper Broker，带 telemetry 全链路追踪 | 集成测试 + 指标验证 | Phase 2.1 + 2.2 |
| 4 | **热点识别** — 基于 tracing 数据分析瓶颈，决定 Rust 化候选 | 性能报告 | Phase 2.3 |

**设计原则：**
- Agent Engine 先用纯 TS 实现，接口预留 napi-rs 替换空间
- broker-gateway 先做 paper trading 版本，实盘接口与 paper 同契约
- 风控先做 TS 基础检查（金额阈值、频率限制），复杂模型后续 Rust 化

### Phase 3 — Rust 性能优化

根据 Phase 2 识别的热点进行 Rust 化，**不预先 Rust 化尚未运行的模块**。

| 优先 | 模块 | 模式 | 触发条件 |
|------|------|------|---------|
| 🥇 | `agent-engine` 热点路径 | napi-rs | Phase 2.4 确认计算密集 |
| 🥇 | `ws-subscription` | 独立进程 | 实盘行情吞吐需求 |
| 🥈 | `risk-core` | napi-rs | 风控规则复杂度超出 TS 性能预算 |
| 🥉 | `broker-gateway` | 独立进程 | 订单频率 + 延迟要求 |

此阶段需完成：
- 创建 Cargo workspace
- `arch-guardian` 跨层/跨语言边界规则（已就绪）
- Rust 代码硬性规范：`catch_unwind`、统一错误码、trace_id 传递

> ⚠️ 不要提前 Rust 化。先让 TS 版本跑起来，用 `pprof` 或 telemetry 追踪数据识别真实热点。

### Phase 4 — AI 编排层

各层工具化接口就绪后，AI 编排层才有真实的调度目标。

| Sprint | 交付 | 关键决策 |
|--------|------|---------|
| S1 | LLM 网关 (封装 OpenAI API) + 硬编码 `echo` Agent | 验证 gRPC 链路 |
| S2 | 工具注册表 (声明式配置) + 单轮工具调用 | 工具 Schema 契约测试 |
| S3 | 多轮对话 + 策略路由器 + 人机环确认 | AI 安全边界 |
| S4 | 事件订阅 (AI Agent 订阅风控告警) | 消息总线集成 |

> ⚠️ 避免过度抽象：初期工具注册表用配置文件 + 代码生成，不用运行时动态发现；记忆用内存 + 关键事件持久化，不上向量数据库。

### Phase 5 — Python 集成

- Python 服务放入对应层级（`strategy-signal/factor-lab/`、`apps/notebook/`）
- Python 训练模型 → 导出 ONNX → Rust/TS 推理
- Python 回测服务包装为独立 HTTP/gRPC 服务，由 `ai-orchestrator` 调用
- 消息总线串联各语言服务

---

## 附录：统一错误码体系草案

| 范围 | 层级 | 示例 |
|------|------|------|
| `1xxxx` | market-interface | `10001` 行情源不可用 |
| `2xxxx` | strategy-signal | `20001` 规则执行超时 |
| `3xxxx` | trading-engine | `30001` 风控拒绝, `30002` 订单被拒 |
| `4xxxx` | ai-orchestrator | `40001` LLM 超时, `40002` 工具未找到 |
| `5xxxx` | data-storage | `50001` 数据查询失败 |
| `9xxxx` | shared | `90001` 参数校验失败, `90002` 认证失败 |

所有跨语言调用 (gRPC、napi) 返回统一错误码，方便 AI Agent 根据错误码执行重试或降级策略。
