## Context

现有 scanner 的 3 条规则（volume_spike、ma_cross、breakout）均为手写计算逻辑，缺乏 TA 指标库支持。要扩展更多规则需引入专业 TA 库。

项目技术栈：TypeScript + RxJS，数据流优先。未来会引入实时数据流（WebSocket），因此 TA 库需同时支持批量计算（历史回测）和流式计算（实时 tick）。

## Goals / Non-Goals

**Goals:**
- 引入一个可靠的 Node.js TA 库，覆盖常用指标
- 实现 4 条新规则：RSI、MACD、布林带、随机指标
- 每条规则支持信号类型选择和参数自定义
- 保持现有规则接口不变（`ScanRule.evaluate(candles, params)`）

**Non-Goals:**
- 不修改 scanner 核心调度逻辑（performScan）
- 不修改 API 接口（POST /scan 契约不变）
- 不做跨 symbol 的规则组合分析
- 不涉及实时流式处理（将来再做）

## Decisions

### 技术选型：wickra vs technicalindicators

| 维度 | technicalindicators | wickra ✅ |
|------|-------------------|-----------|
| 指标数量 | 29 | 423 |
| 核心语言 | 纯 TypeScript | Rust（napi-rs 绑定） |
| 性能 | 纯 JS | 快 3-400x |
| 流式支持 | nextValue() | O(1) 状态机原生支持 |
| 安装 | npm install | npm install（无系统依赖） |
| 成熟度 | 2k+ stars | 较新（v0.5.8） |

**选择 wickra**：性能优势大 + 流式原生设计与 RxJS 架构匹配 + 一个库覆盖所有当前和未来需求。风险（API 变动）可控——规则层做了抽象隔离，换库只需改 evaluate 内部实现。

### 规则接口

保持现有 `ScanRule` 接口不变：
```typescript
evaluate(candles: Candle[], params: Record<string, unknown>): string | null
```

每个规则接受 params 中的信号类型和参数，返回中文描述（匹配）或 null（不匹配）。

### 输出格式

wickra 的 batch() 输出对某些指标是平坦数组（Bollinger 每 bar 4 个值，Stochastic 每 bar 2 个值），规则内部封装了 `extract` 辅助函数来解析，调用方无需关心。

## Risks / Trade-offs

- **[风险] wickra v0.5.x API 可能变动** → 规则实现只用了最稳定的 `constructor` + `batch()` 接口，换库成本低
- **[风险] Rust native 模块的平台兼容性** → 已在本机 (macOS) 验证通过，CI 需确保平台覆盖
- **[取舍] 大量指标 vs 学习成本** → wickra 有 423 个指标，但目前只用了 5 个（含 SMA/EMA），按需引入即可
