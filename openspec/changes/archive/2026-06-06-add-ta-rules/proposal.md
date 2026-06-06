## Why

当前 scanner 只有 3 条规则（放量、均线交叉、突破），覆盖维度不足。需要引入更多技术分析指标（RSI、MACD、布林带、随机指标等），让 scanner 能检测超买超卖、趋势强度、波动率变化等常见交易信号。

## What Changes

- 新增 wickra 依赖（Rust 核心 TA 库，Node.js 绑定，423 个指标）
- 实现 4 条新 TA 规则：RSI、MACD、布林带、随机指标 (Stochastic)
- 每条规则附带完整的单元测试
- 规则注册到 scanner 规则注册表，通过 POST /scan 可用

## Capabilities

### New Capabilities
- `rsi`: RSI 超买/超卖检测。支持自定义周期和阈值，当价格进入超买或超卖区域时触发。
- `macd`: MACD 金叉/死叉/柱线方向检测。支持快线、慢线、信号线周期自定义，支持四种信号类型。
- `bollinger`: 布林带突破/收窄检测。支持自定义周期和标准差倍数，可检测价格突破上下轨或带宽收窄。
- `stochastic`: 随机指标超买/超卖/交叉检测。支持 K/D 周期和阈值自定义，可检测超买超卖区域和 K/D 交叉。

### Modified Capabilities
- （无现有规则需要修改）

## Impact

- `apps/scanner/`: 新增 `rules/ta/rsi.ts`、`rules/ta/macd.ts`、`rules/ta/bollinger.ts`、`rules/ta/stochastic.ts`
- `apps/scanner/`: 新增 4 个对应的 `.test.ts` 文件
- `apps/scanner/`: 新增依赖 `wickra`（通过 npm 安装，Rust native 模块，无系统依赖）
- `rules/index.ts`: 注册 4 条新规则
- 无 API 变更，无 Breaking Changes，存量 3 条规则不受影响
