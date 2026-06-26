## ADDED Requirements

### Requirement: CHoCH Detection Algorithm

系统 SHALL 提供 `findCHoCHs(swings)` 函数，从 Zigzag 摆动点序列中检出所有 Change of Character (CHoCH) 事件。

**Bullish CHoCH（下跌→上涨）检测条件**：
- 取最后 3 个高点 `h[−3]`, `h[−2]`, `h[−1]`
- `h[−3].price > h[−2].price`（前两个高点逐渐降低，建立下降背景）
- `h[−1].price > h[−3].price`（当前高点突破第一个降低的高点）

**Bearish CHoCH（上涨→下跌）检测条件**：
- 取最后 3 个低点 `l[−3]`, `l[−2]`, `l[−1]`
- `l[−3].price < l[−2].price`（前两个低点逐渐升高，建立上升背景）
- `l[−1].price < l[−3].price`（当前低点跌破第一个升高的低点）

#### Scenario: Bullish CHoCH detected in downtrend

- **WHEN** swings 包含序列 `[High@110, Low@100, High@105, Low@95, High@115, ...]`，即前两个高点递减（110 > 105），第三个高点（115）突破第一个高点（110）
- **THEN** `findCHoCHs` SHALL 返回一个 bulligh CHoCH 事件，`swingIndex` 指向 High@115 在 swings 数组中的位置，`triggerSwingIndex` 指向前一个 swing（Low@95）

#### Scenario: Bearish CHoCH detected in uptrend

- **WHEN** swings 包含序列 `[Low@90, High@110, Low@95, High@120, Low@92, ...]`，即前两个低点递增（90 < 95），第三个低点（92）跌破第一个低点（90）
- **THEN** `findCHoCHs` SHALL 返回一个 bearish CHoCH 事件，`swingIndex` 指向 Low@92 在 swings 数组中的位置，`triggerSwingIndex` 指向前一个 swing（High@120）

#### Scenario: No CHoCH when insufficient swings

- **WHEN** swings 数组长度 < 5
- **THEN** `findCHoCHs` SHALL 返回空数组

#### Scenario: No CHoCH when no structural break

- **WHEN** swings 中所有高点持续创新高且所有低点持续创新高（强上升趋势）
- **THEN** `findCHoCHs` SHALL 返回空数组

### Requirement: Last CHoCH Helper

系统 SHALL 提供 `findLastCHoCH(swings)` 函数，返回 swings 数组中**最后一个** CHoCH 事件的 swing 索引，若不存在则返回 `null`。

#### Scenario: Returns index of last CHoCH

- **WHEN** swings 中存在多个 CHoCH 事件（分别在索引 8 和索引 15）
- **THEN** `findLastCHoCH` SHALL 返回 15

#### Scenario: Returns null when no CHoCH exists

- **WHEN** swings 中不存在任何 CHoCH 事件
- **THEN** `findLastCHoCH` SHALL 返回 `null`

### Requirement: Market Structure v2 Rule — CHoCH-Anchored Detection

系统 SHALL 提供 `marketStructureV2Rule` 规则，内部执行以下步骤：

1. 通过 Zigzag 检测摆动点
2. 调用 `findLastCHoCH` 寻找最后一个趋势反转点
3. 若找到 CHoCH：以 CHoCH 前的反向极点作为当前趋势起点，仅分析起点之后的 swing
4. 若未找到 CHoCH：退化为全量 swing 分析
5. 输出结构分析结果（上升结构 / 下降结构 / 震荡）

#### Scenario: Accurately identifies current uptrend after bullish CHoCH

- **WHEN** 500 根 K 线的前 300 根经历下降趋势（LH/LL 结构），后 200 根经历 bullish CHoCH 转为上升趋势（HH/HL 结构）
- **THEN** 规则 SHALL 检测到当前为「上升结构」，不被前 300 根的下降结构点干扰

#### Scenario: Accurately identifies current downtrend after bearish CHoCH

- **WHEN** K 线数据先经历上升趋势后 bearish CHoCH 转为下降趋势
- **THEN** 规则 SHALL 检测到当前为「下降结构」

#### Scenario: Degrades to range when CHoCH slice has too few swings

- **WHEN** 找到最后一个 CHoCH 但切片后 swing 数量 < 3
- **THEN** 规则 SHALL 返回「震荡区间」

#### Scenario: Falls back to full analysis when no CHoCH found

- **WHEN** `findLastCHoCH` 返回 `null`
- **THEN** 规则 SHALL 使用全部 swing 进行结构分析，行为等价于 v1 的纯结构检测（不含 EMA 部分）

### Requirement: Shared Zigzag Utilities

系统 SHALL 提供 `zigzag-utils.ts` 模块，导出 `computeZigzagAtr`、`zigzag` 函数和 `Swing` 接口，消除 `bos.ts` 中的重复实现。

#### Scenario: Bos rule uses shared zigzag utilities

- **WHEN** `bosRule.evaluate()` 被调用
- **THEN** BoS 检测 SHALL 使用从 `zigzag-utils.ts` 导入的 `computeZigzagAtr` 和 `zigzag`，输出与重构前完全一致

#### Scenario: Market structure v1 re-exports shared utilities

- **WHEN** 外部代码从 `market-structure.ts` 导入 `computeZigzagAtr`
- **THEN** 导入的值 SHALL 与从 `zigzag-utils.ts` 直接导入的值相同（re-export 保持向后兼容）
