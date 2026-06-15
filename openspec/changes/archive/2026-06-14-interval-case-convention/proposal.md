## Why

当前 K 线周期命名使用全小写格式（`1m`, `5m`, `1h`, `1d`, `1w`），存在两个问题：

1. **`1m` 歧义**：`m` 可被理解为 "minute"（分钟）或 "month"（月），而行业惯例中分钟用小写 `m`、月用大写 `M`（如 Binance `1M`、TradingView `"M"`、CCXT `1M`）。我们目前不支持月周期，但未来扩展时会产生冲突。
2. **与行业惯例不一致**：主流平台（TradingView、Binance、OKX、CCXT）对日以上周期均使用大写字母（`D`/`W`/`M`），我们的全小写格式在数据源适配层需要额外的大小写转换逻辑。

本次变更引入"**日线为界，以下小写、以上大写**"的命名规则，从根源上消除歧义，与行业惯例对齐。

## What Changes

- **BREAKING**: `Interval` branded string 的校验规则从 `/^\d+[mhdw]$/` 改为 `/^\d+[smhDWM]$/`
  - 秒: `30s`（小写 `s`）— 新增支持
  - 分: `1m`, `5m`, `15m`（小写 `m`）— 不变
  - 时: `1h`, `4h`（小写 `h`）— 不变
  - **日: `1D`**（大写 `D`）— **从 `1d` 改为 `1D`**
  - **周: `1W`**（大写 `W`）— **从 `1w` 改为 `1W`**
  - **月: `1M`**（大写 `M`）— 新增支持（此前不支持）
- 更新 `interval.ts` 的校验正则、错误消息、TSDoc 示例
- 更新 `openspec/specs/shared--core-types/spec.md` 中的 Interval 定义
- 更新 `AGENTS.md` 中的 K 线周期约定
- 更新 `src/shared/core-types/README.md` 中的格式说明
- 更新各适配器中的周期映射逻辑（OKX mappers、pytdx-adapter 等）
- 更新所有硬编码了 `'1d'`、`'1w'` 的测试文件和源代码（`1h`/`1m` 不变）
- `sync-eligibility.ts` 的 `parseIntervalToMs()` 已兼容大小写，无需修改逻辑

## Capabilities

### Modified Capabilities

- `shared--core-types`: `Interval` 类型的校验规则变更，新增秒/月支持，日以上改用大写
- `AGENTS.md`: 更新约定规范章节中的 K 线周期格式说明

### New Capabilities

- （无新增能力，仅为现有类型系统的规范对齐）

## Impact

| 影响范围 | 变更类型 |
|---------|---------|
| `src/shared/core-types/src/interval.ts` | 正则 + TSDoc 更新 |
| `openspec/specs/shared--core-types/spec.md` | Interval 定义更新 |
| `AGENTS.md` | 约定规范更新 |
| `src/shared/core-types/README.md` | 文档格式说明更新 |
| `src/data-storage/sync-engine/src/sources/okx/mappers.ts` | `intervalToOkxBar()` 适配新格式 |
| `src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts` | 字符串比较逻辑更新 |
| `src/shared/core-types/src/interval.test.ts` | 测试用例更新 |
| 各处 `'1d'`/`'1w'` 硬编码 | 批量替换为 `'1D'`/`'1W'` |
| 配置文件 `sync.config.json` | 其中的 `intervals` 数组值（如 `1d` → `1D`） |
