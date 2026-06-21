# Strategy Runner 设计 — Python 策略运行与执行边界

**日期**: 2026-06-21
**状态**: 草案（待审核）
**取代**: `2026-06-20-strategy-runner-architecture-design.md`（架构方向变更）

---

## 1. 关键决策

| 决策 | 选择 | 理由 |
|------|------|------|
| Runner 语言 | **Python** (FastAPI) | 策略生态压倒性优势（pandas, TA-Lib, scikit-learn）；同进程 import 消除桥接开销 |
| 策略语言 | **Python** | 策略在 Runner 同进程内 `import`，零序列化 |
| 通信方式（TS↔Runner） | **HTTP** (Phase 2) → **gRPC** (Phase 3) | 与 scanner 平级，统一模式；Phase 3 升 gRPC 时接口不变 |
| 数据访问 | **asyncpg 直连 PG+TimescaleDB** | 数据不经过 Orchestrator 中转，避免序列化瓶颈 |
| 命名 | **`strategy-runner`**（原 `agent-engine`） | 消除 AI 歧义；与同层 `scanner`、`backtester` 形成动词-名词命名模式 |

### 与旧架构的核心差异

| 维度 | 旧设计 (2026-06-20) | 新设计 (2026-06-21) |
|------|---------------------|---------------------|
| Runner 语言 | TypeScript | **Python** |
| 策略执行 | TS 子进程调 Python（NDJSON 桥接） | **同进程 import**（零桥接） |
| 数据推送 | Runner 推送 K 线到策略 stdin | **策略自行查询 PG** |
| 策略协议 | `on_bar(ctx)` + `score()` + `suggest()` 多方法 | **单一 `evaluate(candles, params)`** |
| 必填字段 | `name`, `symbols`, `timeframe` | **仅 `id`** |

---

## 2. Python 策略协议（最小约束）

### 2.1 Strategy 基类

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Optional
from enum import Enum
import pandas as pd


class SignalDirection(Enum):
    LONG = "long"
    SHORT = "short"
    NEUTRAL = "neutral"


@dataclass
class Signal:
    """
    策略评估结果。

    一个类型承载四种模式：
    - 扫描匹配：返回 Signal(...)
    - 图表打分：Signal(score=72, sub_scores={...})
    - Checklist 预填：Signal(sub_scores={"趋势": 80, ...})
    - 交易建议：Signal(direction=LONG, strength=0.8, reason="...")
    """
    direction: SignalDirection
    strength: float                    # 0.0 ~ 1.0
    reason: str                        # 人类可读理由

    # 可选扩展（按需返回，Runner 不检查不依赖）
    score: Optional[float] = None       # 综合评分 0~100。None = 策略未提供打分能力，非"0 分"
    sub_scores: dict[str, float] = field(default_factory=dict)  # Checklist 子项
    evidence: dict[str, str] = field(default_factory=dict)      # 规则匹配摘要
    meta: dict = field(default_factory=dict)                    # 任意扩展

    @classmethod
    def buy(cls, strength: float, reason: str, **kwargs):
        return cls(direction=SignalDirection.LONG, strength=strength, reason=reason, **kwargs)

    @classmethod
    def sell(cls, strength: float, reason: str, **kwargs):
        return cls(direction=SignalDirection.SHORT, strength=strength, reason=reason, **kwargs)

    @classmethod
    def neutral(cls, reason: str = "", **kwargs):
        return cls(direction=SignalDirection.NEUTRAL, strength=0.0, reason=reason, **kwargs)


class Strategy(ABC):
    """策略基类。硬性要求仅 `id` 和 `evaluate`，其余全部可选。"""

    id: str   # 唯一标识，Runner 用此索引和调度

    @abstractmethod
    def evaluate(
        self,
        candles: pd.DataFrame,          # columns: [open, high, low, close, volume, timestamp]
        params: dict | None = None,
    ) -> Optional[Signal]:
        """
        评估 K 线序列。

        返回 Signal → 触发信号
        返回 None   → 不触发

        Runner 负责传入 K 线，策略负责纯粹逻辑。
        """
        ...
```

### 2.2 设计原则

- **仅 `id` 必填。** `name`、`description`、`version` 等由策略作者自行决定是否声明。Runner 只索引 `id`。
- **不做能力声明检查。** Runner 不强制 `supports_batch` / `supports_scoring` 等标记。策略能做什么由 `evaluate` 的返回值说了算：
  - 返回 `Signal(score=72)` → Runner 就知道你能打分
  - 返回 `Signal(...)` → 就知道你能发信号
  - 返回 `None` → 不触发
- **不做生命周期回调。** 如果策略有状态（加载了模型），用 `__init__` 管理，和 Runner 无关。
- **单一入口。** `on_bar` / `score` / `suggest` / `checklist` 四合一到 `evaluate`，Signal 字段承载差异语义。

### 2.3 最简策略

```python
from strategy_runner.core.protocol import Strategy, Signal

class MyStrategy(Strategy):
    id = "my_strat"

    def evaluate(self, candles, params=None):
        if candles['close'].iloc[-1] > candles['close'].iloc[-2]:
            return Signal.buy(strength=0.8, reason="涨了")
        return None
```

### 2.4 策略示例（展示全部四个维度）

```python
import talib
from strategy_runner.core.protocol import Strategy, Signal, SignalDirection

class BreakoutV3(Strategy):
    id = "breakout_v3"

    def evaluate(self, candles, params=None):
        close = candles['close'].values
        high = candles['high'].values
        volume = candles['volume'].values
        pp = params or {}

        upper, middle, lower = talib.BBANDS(
            close, timeperiod=pp.get('bb_period', 20),
            nbdevup=pp.get('bb_std', 2), nbdevdn=pp.get('bb_std', 2))
        rsi = talib.RSI(close, timeperiod=pp.get('rsi_period', 14))
        avg_vol = pd.Series(volume).rolling(20).mean().values

        vol_factor = volume[-1] / avg_vol[-1] if avg_vol[-1] > 0 else 1
        if close[-1] > upper[-1] and rsi[-1] > pp.get('rsi_min', 50) and vol_factor > pp.get('volume_factor', 1.5):
            strength = min(1.0, (close[-1] - upper[-1]) / upper[-1] * 10 + 0.5)
            return Signal(
                direction=SignalDirection.LONG,
                strength=round(strength, 2),
                reason=f"布林带突破(价格{close[-1]:.0f}>上轨{upper[-1]:.0f}) "
                       f"+ RSI({rsi[-1]:.0f}) + 放量({vol_factor:.1f}x)",
                evidence={
                    "breakout": f"突破布林上轨 {upper[-1]:.0f}",
                    "rsi": f"RSI {rsi[-1]:.0f}",
                    "volume": f"量比 {vol_factor:.1f}",
                },
                score=round(strength * 100),
                sub_scores={
                    "布林带": min(100, (close[-1] - middle[-1]) / (upper[-1] - middle[-1]) * 50 + 50),
                    "RSI": rsi[-1],
                    "成交量": min(100, vol_factor * 30),
                },
            )
        return None
```

---

## 3. Strategy Runner 服务架构

### 3.1 目录结构

```
src/strategy-signal/strategy-runner/
├── server/
│   ├── main.py                    ← FastAPI 入口
│   ├── config.py                  ← 环境变量、PG 连接配置
│   ├── db.py                      ← asyncpg 连接池（只读查询）
│   ├── registry.py                ← StrategyRegistry：发现/加载/隔离
│   ├── executor.py                ← StrategyExecutor：batch/stream/score 调度
│   ├── routes/
│   │   ├── strategies.py          ← 策略 CRUD + 执行
│   │   └── health.py              ← /health + /metrics
│   └── proto/                     ← gRPC proto（Phase 3 启用）
│       └── strategy.proto
├── strategies/                    ← 用户策略目录
│   ├── __init__.py
│   └── example_breakout.py
├── core/
│   ├── protocol.py                ← Strategy / Signal / SignalDirection
│   └── types.py                   ← RunRequest / RunResponse / ScanError
├── pyproject.toml
├── Dockerfile
└── tests/
    ├── test_protocol.py
    ├── test_registry.py
    └── test_executor.py
```

### 3.2 进程模型

```
Phase 2（HTTP，与 scanner 同级）：

  PM2 / Docker Compose
  ├── scanner          (TS,    Fastify, :3000)
  ├── strategy-runner  (Python, FastAPI, :3001)
  └── orchestrator     (TS,    Fastify, :4000)
       ├── scannerClient  → :3000
       └── runnerClient   → :3001

Phase 3（升 gRPC，HTTP API 契约不变）：
  scanner 和 runner 内启 gRPC server，
  orchestrator client 从 HTTP 切 gRPC，
  同一套 proto 定义。
```

### 3.3 API

| 方法 | 路径 | 说明 | 阶段 |
|------|------|------|------|
| GET | `/api/v1/strategies` | 已注册策略列表 | Phase 2 |
| POST | `/api/v1/strategies/register` | 注册策略（file / inline） | Phase 2 |
| POST | `/api/v1/strategies/{id}/run` | 执行批量扫描 | Phase 2 |
| POST | `/api/v1/strategies/{id}/run/stream` | SSE 流式扫描 | Phase 3 |
| POST | `/api/v1/strategies/{id}/score` | 单标的打分 | Phase 3 |
| GET | `/api/v1/strategies/{id}/checklist` | 获取 Checklist 模板 | Phase 4 |
| GET | `/health` | 健康检查 | Phase 2 |
| GET | `/metrics` | Prometheus 指标 | Phase 2 |

#### `POST /api/v1/strategies/{id}/run` 请求/响应

```python
# Request
{
  "symbols": ["OKX:BTC-USDT-SWAP", "OKX:ETH-USDT-SWAP"],  # 空数组 = 全市场
  "interval": "1D",
  "from": 1710000000000,
  "to": 1718640000000,
  "params": {"lookback": 30}        # 可选，覆盖策略内部默认参数
}

# Response
{
  "strategy_id": "breakout_v3",
  "signals": [                          # 每个 signal 的 symbol 由 Executor 附加
    {
      "symbol": "OKX:BTC-USDT-SWAP",   # ← 策略无需自己返回 symbol
      "direction": "long",
      "strength": 0.85,
      "reason": "...",
      "evidence": {...},
      "score": 85,
      "sub_scores": {...}
    }
  ],
  "scanned": 500,
  "matched": 12,
  "errors": [                        # 部分失败不退全量
    {"symbol": "OKX:XXX-USDT", "error": "数据不足", "error_code": "20004"}
  ],
  "duration_ms": 3421
}
```

### 3.4 策略注册（两条路径）

```python
# 路径 A：从文件加载（用户手动编写）
{
  "source": "file",
  "path": "my_custom_strategy.py",
  "activate": true
}

# 路径 B：从代码字符串注册（为 Phase 4 NL 生成储备）
{
  "source": "inline",
  "code": "class MyStrategy(Strategy):\n    id = 'nl_gen_v1'\n    def evaluate(...): ...",
  "activate": true
}
```

### 3.5 Registry 核心设计

```python
class StrategyRegistry:
    """策略注册中心。"""

    def __init__(self, strategies_dir: str = "strategies/"):
        self._strategies: dict[str, Strategy] = {}
        self._status: dict[str, str] = {}       # active | error | disabled
        self._errors: dict[str, str] = {}

    async def discover(self) -> list[str]:
        """扫描 strategies/ 目录，发现所有 Strategy 子类并注册"""
        ...

    async def register(self, strategy: Strategy) -> None:
        """注册策略。ID 冲突返回错误、异常隔离"""
        ...

    async def register_inline(self, code: str) -> Strategy:
        """从代码字符串注册（exec 在受限命名空间中）"""
        ...

    async def unregister(self, strategy_id: str) -> None:
        """注销策略"""
        ...

    def get(self, strategy_id: str) -> Strategy:
        """按 ID 获取"""

    def list(self) -> list[dict]:
        """列出所有策略摘要（不含代码）"""

    def mark_error(self, strategy_id: str, error: str) -> None:
        """标记策略异常状态"""
```

### 3.6 Executor 核心设计

```python
class StrategyExecutor:
    """策略执行引擎。"""

    def __init__(self, registry: StrategyRegistry, db: KlineQuery):
        self._registry = registry
        self._db = db

    async def run_batch(self, request: RunRequest) -> RunResponse:
        """
        批量扫描。

        流程：
        1. 验证策略存在
        2. 解析 symbol 列表（指定或全市场）
        3. 对每个 symbol → await db.query_kline() → strategy.evaluate()
        4. 策略隔离：单个 evaluate 异常不中断其他 symbol
        5. 返回聚合结果（含 errors 列表）
        """
        ...

    async def _evaluate_safe(
        self, strategy: Strategy, symbol: str,
        candles: pd.DataFrame, params: dict,
    ) -> Optional[Signal]:
        """
        安全执行 evaluate。

        - try/except 捕获所有异常
        - 异常不传播到上层
        - 记录日志 + 标记策略 error 状态
        - 连续 N 次失败自动 disabled

        注意：Strategy.evaluate() 返回的 Signal 不含 symbol。
        Executor 在返回前将 symbol 附加到 RunResponse.signals[] 的上下文中，
        策略无需关心自己在处理哪个标的。
        """
        ...
```

### 3.7 数据访问

Python 侧使用 `asyncpg` 连接池直连 PG+TimescaleDB，读取 Canonical 表（`kline_a`）：

```python
# db.py
import asyncpg

pool: asyncpg.Pool | None = None

async def init_pool(dsn: str) -> None:
    global pool
    pool = await asyncpg.create_pool(dsn, min_size=2, max_size=10)

async def query_kline(
    symbol: str, interval: str, start_ms: int, end_ms: int,
) -> list[dict]:
    async with pool.acquire() as conn:
        rows = await conn.fetch("""
            SELECT open, high, low, close, volume, timestamp
            FROM kline_a
            WHERE symbol = $1 AND interval = $2
              AND timestamp >= $3 AND timestamp <= $4
            ORDER BY timestamp ASC
        """, symbol, interval, start_ms, end_ms)
        return [dict(r) for r in rows]
```

**与 TS 侧 PgDataStore 的关系**：两地各自读 PG（都是只读），互不排斥。`symbol` 格式保持项目规范 `EXCHANGE:BASE/QUOTE`。

---

## 4. 策略隔离（硬性要求）

| 机制 | 实现 |
|------|------|
| **异常捕获** | `_evaluate_safe()` 包裹 `try/except`，单策略异常不中断同批次其他 symbol |
| **错误阈值** | 同一策略连续失败 N 次（默认 5）→ Executor 自动标记 `disabled` |
| **禁用传播** | disabled 策略只跳过该策略，不影响其他策略调度 |
| **超时控制** | Phase 3 添加 `asyncio.wait_for(evaluate(), timeout=30)` |
| **资源配额** | Phase 3 添加每个策略的内存/CPU 监控（psutil） |

### 与 inline 注册的特别关系

`source: "inline"` 注册的策略（来自 NL 生成）执行 `exec()` 时在受限命名空间中进行。Phase 2 的「受限」是进程级隔离（异常捕获），Phase 4+ 可升级为容器级沙箱。

---

## 5. 与 Scanner 的关系

Strategy Runner **不替代** Scanner，两者**共存、互补**：

| | Scanner (TS, 已有) | Strategy Runner (Python, 新建) |
|------|-------------------|-------------------------------|
| 规则定义 | `ScanRule` 接口，编译期注册 | `Strategy` ABC，运行时可注册 |
| 规则数量 | 7 条固定内置 | 不限，用户自定义 |
| 组合逻辑 | AND（多规则同时满足） | 单策略内任意逻辑 |
| 数据访问 | PgDataStore (TS) | asyncpg 直连 (Python) |
| 定位 | **快速预筛** | **深度分析** |

典型协作：

```
Orchestrator
  ├─ Scanner: 粗筛 500 → 50 个候选（放量 + 均线金叉，AND 组合）
  └─ Runner:  精筛 50  → 8 个高置信信号（Python 策略深度分析）
```

---

## 6. 端到端数据流

```
Dashboard
    │ POST /api/scan  { strategy: "breakout_v3", source: "okx", interval: "1D" }
    ▼
Orchestrator (TS, :4000)
    │ 1. runnerClient.listStrategies() 确认策略存在
    │ 2. runnerClient.runStrategy("breakout_v3", { symbols, interval, from, to })
    ▼
Strategy Runner (Python, :3001)
    │ 3. registry.get("breakout_v3")
    │ 4. executor.run_batch(request)
    │    ├─ resolve_symbols() → asyncpg SELECT DISTINCT symbol FROM kline_a
    │    ├─ for each symbol:
    │    │   ├─ db.query_kline(symbol, ...) → pd.DataFrame
    │    │   └─ strategy.evaluate(candles, params) → Signal | None
    │    └─ return RunResponse(signals=[...], scanned=N, matched=M)
    ▼
Orchestrator
    │ 5. 映射为 API 响应格式
    │ 6. 审计日志（trace_id, strategy_id, 信号数量）
    ▼
Dashboard 展示结果
```

**关键边界：K 线数据不经过 Orchestrator 中转**。Runner 直连 PG，Orchestrator 只传参数和收结果。

---

## 7. 错误处理

沿用架构附录 A 统一错误码（`2xxxx` = strategy-signal 层）：

| 错误码 | 场景 | HTTP | 处理 |
|--------|------|------|------|
| `20001` | 策略 ID 不存在 | 404 | 返回错误详情 |
| `20002` | `evaluate()` 抛异常 | — | `_evaluate_safe` 捕获，该 symbol 跳过 |
| `20003` | 策略连续失败 N 次 | — | 自动 disabled |
| `20004` | K 线数据查询失败 | — | 该 symbol 跳过，warn 日志 |
| `20005` | inline 代码注册失败 | 400 | 返回编译错误详情 |
| `20006` | 策略 ID 冲突 | 409 | 返回已有策略摘要 + 冲突原因 |

**原则：部分失败不退全量。** 500 个标的中 1 个失败，499 个结果照样返回，失败的列在 `errors` 字段。

---

## 8. 可观测性

### 8.1 trace_id 贯穿

```
Orchestrator 生成 trace_id
    │ HTTP Header X-Trace-Id → Runner
    ▼
Runner 注入到所有日志：
    logger.info("策略执行", extra={"trace_id": ..., "strategy_id": ..., "symbols_count": ...})
```

### 8.2 指标

| 指标 | 类型 | 含义 |
|------|------|------|
| `runner_evaluate_duration_ms` | Histogram | 单次 evaluate 耗时 |
| `runner_batch_duration_ms` | Histogram | 整批扫描耗时 |
| `runner_errors_total` | Counter | 策略异常数（按 strategy_id 分） |
| `runner_signals_total` | Counter | 产生信号数 |
| `runner_strategies_active` | Gauge | 活跃策略数 |

### 8.3 审计日志

所有工具调用记录到不可变审计表（与架构 §8 一致）：

| 字段 | 值 |
|------|-----|
| `trace_id` | 全局追踪 ID |
| `agent_id` | `strategy-runner` |
| `tool` | `run_strategy` |
| `params` | `{strategy_id, symbols, interval}` |
| `result` | `{scanned, matched, error_count}` |

---

## 9. 对现有架构文档的变更

| 原内容 | 变更 |
|--------|------|
| `agent-engine`（TypeScript, Phase 2.1） | → `strategy-runner`（**Python**, Phase 2.1） |
| Phase 5「Python 集成」虚线规划 | → Phase 2.1 提前落地，Python 作为策略层主力 |
| Phase 2 原则「TS 优先，热点后 Rust 化」 | → 策略层 Python 优先；Rust 仍负责 trading-engine + ws-subscription |
| 目录 `strategy-signal/agent-engine/` | → `strategy-signal/strategy-runner/` |
| 数据管道角色 | → 新增 Python 直连 PG（asyncpg），与 PgDataStore 并列只读 |

**不变项**：依赖方向、工具化接口（`ToolDefinition`）、错误码体系、trace_id 贯穿。

---

## 10. 未来扩展蓝图

### 10.1 NL → 策略代码 (Phase 4)

```
User: "我想监控放量突破 20 日高点的股票"
    │
Orchestrator (Phase 4, LLM)
    │ LLM 理解意图 → 生成 Python 策略代码
    ▼
POST /api/v1/strategies/register  { source: "inline", code: "..." }
    │
Runner: registry.register_inline(code)
    │ 策略立即可用
```

`source: "inline"` 路径已存在（Phase 2），Phase 4 只填调用方。

### 10.2 实时信号 (Phase 3)

| 组件 | Phase 2 | Phase 3 |
|------|---------|---------|
| 数据获取 | Runner 批量查 PG | Runner 订阅 NATS（ws-subscription 推送实时 K 线） |
| 执行模式 | `run_batch` 请求-响应 | 新增 `stream_evaluate` 持续处理 |
| `Strategy.evaluate` 接口 | 不变 | 不变 |

从批量到实时的变化只在 Runner 内部的数据获取方式，策略合约不变。

### 10.3 打分 / Checklist (Phase 3-4)

`Signal.score` + `Signal.sub_scores` 是预埋字段：

```
今天：Signal(score=72, sub_scores={"趋势": 80, "成交量": 55})
  │
未来：
  ├─ chart app 读取 score → 图表标注评分
  ├─ notebook app 读取 sub_scores → Checklist 预填表
  │     ├─ "趋势方向": 80 (自动)
  │     ├─ "成交量确认": 55 (自动)
  │     ├─ "支撑阻力位": — (人工)
  │     └─ "宏观环境": — (人工)
  └─ 人工微调后 → 提交到交易记录
```

**策略作者只需返回 `sub_scores`，Checklist 模板定义是 notebook/chart 应用层的事。**

### 10.4 交易记录自动填写 (Phase 3+)

```
Runner → Signal(reason="...", score=72, sub_scores={...})
  │
Orchestrator → 交易记录服务
  ├─ 决策理由: Signal.reason
  ├─ 综合评分: Signal.score
  ├─ 子项评分: Signal.sub_scores
  └─ 人工补充: 仓位/风控/宏观
```

### 10.5 Scanner 规则迁移

Scanner 的 7 条内置规则可通过 Adapter 包装为 Strategy 协议（Phase 3+），不在此阶段实现。

---

## 11. 未解决问题

- [ ] Python 包管理工具选择（`uv` vs `poetry`）
- [ ] Runner 启动时自动发现策略的机制（文件系统 watch 还是手动注册）
- [ ] inline 注册的安全沙箱（Phase 2 用进程隔离，Phase 4 评估 RestrictedPython / 容器隔离）
- [ ] Runner 自身高可用（Runner 崩溃后策略状态恢复）
- [ ] 多策略并发时的资源竞争（同一 PG 连接池的争用）
