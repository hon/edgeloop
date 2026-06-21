# Strategy Runner 架构设计 — 策略运行与执行边界

**日期**: 2026-06-20
**状态**: ⛔ 已废弃（由 2026-06-21-strategy-runner-design.md 取代）

> 架构方向变更：Runner 从 TypeScript + Python 子进程改为 Python 常驻服务 + 同进程 import。详见新文档。

---

## 1. 背景与动机

当前系统已有 Scanner（手动扫描）和数据管道。但策略的自动化执行链路缺失——用户无法"设定规则后持续监控"，无法"用 Python 写策略然后托管运行"，也无法"研究后一键上实盘"。

本设计定义 Strategy Runner 的架构、Python 策略 SDK 的接口、策略与 Runner 的职责边界，以及分阶段落地路线。

### 1.1 核心问题

| 问题 | 当前状态 | 目标 |
|------|---------|------|
| 策略如何执行？ | Scanner 手动调用 | Runner 持续托管运行 |
| 策略用什么语言？ | 硬编码 TypeScript | Python（生态最强） |
| 研究到实盘怎么通？ | 不连通 | Jupyter → 策略注册 → Runner |
| Runner 和策略谁管什么？ | 不存在 | 明确边界 |

### 1.2 关键决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 策略语言 | **Python** | 量化生态碾压性优势（pandas, TA-Lib, scikit-learn, PyTorch）；从业者标准；TradingView/PineScript 和 MT/MQL 的路线是零售平台约束，不适用于自部署系统 |
| Python 通信方式 | **子进程 stdin/stdout NDJSON** | 已在 PytdxAdapter 验证；最轻量；天然进程隔离 |
| WASM 策略 | **Phase 4 预研** | 确定性执行 + 沙盒安全的长期价值，但 Python→WASM 当前不成熟（Pyodide 30MB+） |
| 命名 | **Strategy Runner** | 消除"Agent"的 AI 歧义；准确描述"托管运行策略"的职责 |

---

## 2. Strategy Runner 核心功能（6 大模块）

### 2.1 策略生命周期管理

```
register(strategy_path)     → 验证 + 返回 strategy_id
start(strategy_id)          → 启动子进程 + 开始接收行情
pause(strategy_id)          → 暂停行情推送（进程保持）
resume(strategy_id)         → 恢复行情推送
stop(strategy_id)           → 终止子进程 + 持久化最终状态
unregister(strategy_id)     → 注销策略 + 清理资源
```

### 2.2 Python 子进程管理

- **Spawn**: `subprocess.spawn("python", ["-m", "edgeloop.runner", "--strategy", path])`
- **Watchdog**: 子进程崩溃 → 自动重启 + 状态恢复 + 上报日志
- **Graceful**: stop 先 SIGTERM（等 5s），超时 SIGKILL
- **Isolation**: 每个策略独立子进程，一个崩不影响其他

### 2.3 行情推送

- 根据策略声明的 `symbols` + `timeframe` 订阅 K 线
- 去重：同 symbol/timeframe 被多个策略订阅时只拉一次
- 推送：每根完整 K 线 → JSON → 子进程 stdin
- Runner 是**行情分流器**，策略不需要自己连 PG

### 2.4 信号收集与校验

```
策略输出 JSON → Runner 读 stdout → 白名单校验 → 路由
```

| 校验项 | 规则 |
|--------|------|
| signal.type | 必须在 `{entry, exit, modify}` 中 |
| signal.size | 必须 > 0 |
| signal.symbol | 必须在策略声明的 symbols 列表中 |

**Runner 做白名单校验，不做质量判断。** 信号质量（confidence, reasoning）由策略自行输出。

### 2.5 状态持久化

Runner 负责保存策略内部状态快照：

```
策略每处理一根 K 线 → Runner 存 PG:
  {strategy_id, bar_index, position, equity, last_signal_at, ...}
```

策略崩溃重启后，Runner 恢复最新快照 → 写入子进程 stdin `{"action": "restore", "state": {...}}` → 从下一根 K 线继续。

**为什么 Runner 存而不是策略自己存**：策略进程不可信。崩溃时它写的任何东西都可能损坏。

### 2.6 管理 API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/strategies` | 策略列表 + 运行状态 |
| POST | `/api/v1/strategies` | 注册新策略 |
| POST | `/api/v1/strategies/:id/start` | 启动策略 |
| POST | `/api/v1/strategies/:id/stop` | 停止策略 |
| GET | `/api/v1/strategies/:id/logs` | 实时日志流 (SSE) |

路由挂在 `ai-orchestrator` 下。

---

## 3. Python 策略 SDK

### 3.1 策略基类

```python
# edgeloop.strategy.Strategy
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional, List

@dataclass
class Bar:
    open: float
    high: float
    low: float
    close: float
    volume: float
    timestamp: int  # Unix ms

@dataclass
class Signal:
    type: str              # "entry" | "exit" | "modify"
    side: str              # "buy" | "sell"
    size: float
    confidence: float      # 0.0 ~ 1.0
    reason: str
    stop_loss: Optional[float] = None
    take_profit: Optional[float] = None

class Context:
    """策略上下文 — Runner 注入的数据和状态"""
    bars: List[Bar]        # 最近 N 根 K 线
    position: float        # 当前持仓量
    equity: float          # 当前权益
    indicators: 'Indicators'  # TA 指标计算器

class Strategy(ABC):
    """策略基类 — 用户继承此类实现自己的策略"""
    
    name: str              # 策略名称
    symbols: List[str]     # 标的列表
    timeframe: str         # K 线周期

    @abstractmethod
    def on_bar(self, ctx: Context) -> Optional[Signal]:
        """每根 K 线到达时调用。返回 Signal 表示触发交易，None 表示不操作。"""
        ...

    def score(self, ctx: Context) -> dict:
        """打分模式 — 对该标的当前状态打分。返回 {total: 7.5, breakdown: {...}}"""
        return {"total": 0}

    def suggest(self, ctx: Context) -> dict:
        """建议模式 — 基于当前状态给出交易建议"""
        return {"action": "hold", "reasoning": ""}

    def checklist(self, ctx: Context) -> List[dict]:
        """自动填充检查打分表。返回 [{field: "趋势", value: "多头", score: 3}]"""
        return []
```

### 3.2 策略示例

```python
class RsiMacdBounce(Strategy):
    name = "RSI-MACD 底背离反转"
    symbols = ["BINANCE:BTC/USDT"]
    timeframe = "1h"

    def on_bar(self, ctx: Context) -> Optional[Signal]:
        rsi = ctx.indicators.rsi(14)
        macd = ctx.indicators.macd(12, 26, 9)

        if rsi.last() < 30 and macd.histogram.turned_positive():
            size = ctx.equity * 0.02 / ctx.indicators.atr(14).last()
            return Signal(
                type="entry",
                side="buy",
                size=size,
                confidence=0.7,
                reason=f"RSI={rsi.last():.1f} 超卖 + MACD 柱翻正",
                stop_loss=ctx.bars[-1].low * 0.98
            )

        if rsi.last() > 70:
            return Signal(type="exit", side="sell", size=ctx.position,
                         confidence=0.5, reason="RSI 超买")

    def score(self, ctx: Context) -> dict:
        rsi = ctx.indicators.rsi(14)
        macd = ctx.indicators.macd()
        return {
            "total": self._calc_total(rsi, macd),
            "breakdown": {
                "rsi_signal": "buy" if rsi.last() < 30 else "neutral",
                "macd_signal": "buy" if macd.histogram[-1] > 0 else "neutral",
            }
        }
```

### 3.3 通信协议

```
Runner → 子进程 stdin (每根 K 线):
{"type": "bar", "data": {"bars": [...], "position": 0, "equity": 10000}}
{"type": "restore", "data": {"state": {...}}}

子进程 stdout → Runner (实时):
{"type": "signal", "data": {"type": "entry", "side": "buy", ...}}
{"type": "score", "data": {"total": 7.5, "breakdown": {...}}}
{"type": "checklist", "data": [{"field": "趋势", "value": "多头", ...}]}
{"type": "log", "data": {"level": "info", "message": "..."}}
```

---

## 4. 策略 vs Runner 职责边界

**核心分界线：Strategy 负责"怎么想"，Runner 负责"怎么跑"。**

### 4.1 全量归属表

| 功能 | Strategy | Runner | App |
|------|:---:|:---:|:---:|
| 指定标的声明范围 | ✓ 声明 | ✓ 执行订阅 | |
| 技术指标计算 (RSI, MACD,…) | ✓ | | |
| 交易指令生成 (`{side, symbol, size}`) | ✓ 产出 | ✓ 白名单校验 + 路由 | |
| 信号质量 / 信心评分 | ✓ | | |
| 交易建议 / 决策 | ✓ | | |
| 全市场扫描调度 | | ✓ 编排 loop | |
| 扫描中单标的计算 | ✓ 执行 | | |
| 实时信号跟踪（持续） | ✓ 计算 | ✓ 管线 | |
| 图表打分 | ✓ 计算 | | ✓ 渲染 |
| Checklist 自动填充 | ✓ 计算 | | ✓ 展示+微调 |
| 交易日志决策字段 | ✓ 提供理由 | ✓ 记录 | ✓ 展示 |
| 策略状态持久化 | | ✓ | |
| 子进程健康管理 | | ✓ | |
| 信号白名单校验 | | ✓ | |

### 4.2 扫描模式的特殊说明

标的扫描（全市场选股）是 Runner 的一个运行模式——**临时注册一个策略实例，跑完就注销**：

```
Runner 接收"扫描全市场"命令
  → 按 symbol 分批
  → 每批启动临时策略实例
  → 收集结果（命中/不命中）
  → SSE 流式推给前端
  → 全部完成后注销临时实例
```

---

## 5. 分阶段路线图

```
Phase 1 ✅         Phase 2                Phase 3              Phase 4                Phase 5
───                ───────                ───────              ───────                ───────
Scanner             Strategy Runner       Python 策略生态      AI + 确定性执行        生态成熟
硬编码规则          多策略托管            回测 + Web IDE        LLM 生成策略            策略市场
数据管道            Python 子进程通信      Jupyter 集成         WASM 运行时(Rust策略)    可视化构建器
用户认证            trading-engine 骨架   参数优化              双轨运行时               多账户组合
```

| 阶段 | 交付物 | 关键能力 |
|------|--------|---------|
| **Phase 2** | Strategy Runner + Python SDK | 策略注册/运行/停止；子进程通信；信号路由 |
| **Phase 3** | 回测框架 + Web IDE + Jupyter | 同一份策略回测和实盘；Notebook→Runner 一键上线 |
| **Phase 4** | AI 策略生成 + WASM 运行时 | LLM 辅助写策略；Rust 策略确定性回测 |
| **Phase 5** | 策略市场 + 可视化构建器 | 社区生态；拖拽式策略构建 |

**当前下一步：Phase 2 — Strategy Runner + Python 子进程通信。**

---

## 6. 未解决问题（待后续讨论）

- [ ] Strategy Runner 和 trading-engine 之间的信号路由协议（gRPC？消息总线？）
- [ ] 策略版本管理（策略修改后，正在运行的实例如何处理？）
- [ ] 多策略并发时的资源限制（每个策略的内存/CPU 配额）
- [ ] Python SDK 的 `indicators` 实现方式（调用 TA-Lib？自己算？）
- [ ] Runner 自身的高可用（Runner 崩溃后如何恢复所有运行中的策略？）
- [ ] 策略回测时的数据注入方式（与实盘行情推送同接口？）
