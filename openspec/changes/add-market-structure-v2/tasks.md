## 1. 提取共享 zigzag 工具

### 1.1 创建 `zigzag-utils.ts`

将 `market-structure.ts` 中的 `Swing` 接口、`computeZigzagAtr`、`zigzag` 提取到新文件。

**文件**: `src/strategy-signal/strategy-runner/src/rules/builtin/zigzag-utils.ts`

```ts
import type { Candle } from '@hon/edgeloop-types'

/** 摆动点：Zigzag 检测到的价格极值点 */
export interface Swing {
  index: number
  price: number
  type: 'high' | 'low'
}

export function computeZigzagAtr(candles: Candle[], period: number = 14): number[] { /* 同 market-structure.ts */ }

export function zigzag(candles: Candle[], atrMap: number[], swingMode: 'atr' | 'percent', swingThreshold: number, minSwingSpan: number): Swing[] { /* 同 market-structure.ts */ }
```

**验证**: `npx vitest run src/strategy-signal/strategy-runner/src/rules/builtin/market-structure.test.ts` 应通过（market-structure 改为 re-export 后行为不变）

### 1.2 重构 `market-structure.ts` 为 re-export

将 `market-structure.ts` 中的 `Swing`、`computeZigzagAtr`、`zigzag` 改为从 `zigzag-utils.ts` re-export，保持向后兼容。

**修改**: 删除重复定义，添加 `export { Swing, computeZigzagAtr, zigzag } from './zigzag-utils'`

**验证**: 同上测试 + `npx tsc --noEmit` 确保类型不报错

### 1.3 重构 `bos.ts` 消除重复

删除 `bos.ts` 中的私有 `computeZigzagAtr`、`zigzag`、`Swing`，改为 import。

**修改**: 添加 `import { computeZigzagAtr, zigzag, type Swing } from './zigzag-utils'`，删除重复代码块

**验证**: `npx vitest run src/strategy-signal/strategy-runner/src/rules/builtin/bos.test.ts` 应通过

---

## 2. 实现 CHoCH 检测算法

### 2.1 创建 `choch.ts`

实现 `findCHoCHs` 和 `findLastCHoCH`。

**文件**: `src/strategy-signal/strategy-runner/src/rules/builtin/choch.ts`

```ts
import type { Swing } from './zigzag-utils'

/** CHoCH 检测事件 */
export interface CHoCHEvent {
  /** 'bullish' = 下跌→上涨, 'bearish' = 上涨→下跌 */
  type: 'bullish' | 'bearish'
  /** CHoCH 发生的 swing 在 swings 数组中的索引 */
  swingIndex: number
  /** 触发 CHoCH 的反向极点 swing 索引（swingIndex - 1） */
  triggerSwingIndex: number
  /** 被突破的价位 */
  brokenLevel: number
  /** 突破方向 */
  direction: 'up' | 'down'
}

/**
 * 从 Zigzag 摆动点中检测所有 CHoCH（Change of Character）信号。
 *
 * 算法：
 * 1. 分离 highs 和 lows
 * 2. 扫描最近 3 个同类型摆动点：
 *    - Bullish CHoCH：h[-3].price > h[-2].price（下降背景）且 h[-1].price > h[-3].price（突破）
 *    - Bearish CHoCH：l[-3].price < l[-2].price（上升背景）且 l[-1].price < l[-3].price（突破）
 *
 * @param swings - Zigzag 摆动点序列
 * @returns CHoCH 事件数组，按时间顺序排列
 */
export function findCHoCHs(swings: Swing[]): CHoCHEvent[] {
  const events: CHoCHEvent[] = []
  if (swings.length < 6) return events // 至少需要 3 个高点 + 3 个低点

  // 分离 highs 和 lows，记录它们在 swings 中的索引
  const highs: Array<{ swing: Swing; swingIndex: number }> = []
  const lows: Array<{ swing: Swing; swingIndex: number }> = []
  for (let i = 0; i < swings.length; i++) {
    if (swings[i].type === 'high') highs.push({ swing: swings[i], swingIndex: i })
    else lows.push({ swing: swings[i], swingIndex: i })
  }

  // 扫描最后 3 个高点，检测 Bullish CHoCH
  if (highs.length >= 3) {
    for (let i = 2; i < highs.length; i++) {
      const [h0, h1, h2] = [highs[i - 2], highs[i - 1], highs[i]]
      // 下降背景：前两个高点递减
      if (h0.swing.price > h1.swing.price && h2.swing.price > h0.swing.price) {
        events.push({
          type: 'bullish',
          swingIndex: h2.swingIndex,
          triggerSwingIndex: h2.swingIndex - 1,
          brokenLevel: h0.swing.price,
          direction: 'up',
        })
      }
    }
  }

  // 扫描最后 3 个低点，检测 Bearish CHoCH
  if (lows.length >= 3) {
    for (let i = 2; i < lows.length; i++) {
      const [l0, l1, l2] = [lows[i - 2], lows[i - 1], lows[i]]
      // 上升背景：前两个低点递增
      if (l0.swing.price < l1.swing.price && l2.swing.price < l0.swing.price) {
        events.push({
          type: 'bearish',
          swingIndex: l2.swingIndex,
          triggerSwingIndex: l2.swingIndex - 1,
          brokenLevel: l0.swing.price,
          direction: 'down',
        })
      }
    }
  }

  return events
}

/**
 * 找到最后一个 CHoCH 信号对应的 swing 索引。
 *
 * 在 findCHoCHs 返回的全部事件中取 swingIndex 最大的，
 * 即为时间上最近的一个 CHoCH。
 *
 * @param swings - Zigzag 摆动点序列
 * @returns 最后一个 CHoCH 的 swing 索引，不存在则返回 null
 */
export function findLastCHoCH(swings: Swing[]): number | null {
  const events = findCHoCHs(swings)
  if (events.length === 0) return null
  return events[events.length - 1].swingIndex
}
```

**验证**:
```bash
npx vitest run src/strategy-signal/strategy-runner/src/rules/builtin/choch.test.ts
```

### 2.2 创建 `choch.test.ts`

**文件**: `src/strategy-signal/strategy-runner/src/rules/builtin/choch.test.ts`

测试用例覆盖：
- Bullish CHoCH 检测（下降趋势中第三个高点突破）
- Bearish CHoCH 检测（上升趋势中第三个低点跌破）
- 数据不足时返回空数组（swings < 6）
- 无趋势反转时返回空数组（纯上升/下降趋势）
- 多个 CHoCH 时 `findLastCHoCH` 返回最后一个
- `findLastCHoCH` 在无 CHoCH 时返回 null

---

## 3. 实现 market-structure-v2 规则

### 3.1 创建 `market-structure-v2.ts`

**文件**: `src/strategy-signal/strategy-runner/src/rules/builtin/market-structure-v2.ts`

```ts
import type { Candle } from '@hon/edgeloop-types'
import type { Rule, RuleContext } from '../types'
import { computeZigzagAtr, zigzag, type Swing } from './zigzag-utils'
import { findLastCHoCH } from './choch'
import { buildStructure, detectState, confirmWithEma, type MarketState } from './market-structure'

export const marketStructureV2Rule: Rule = {
  id: 'market-structure-v2',
  name: '市场结构 V2',
  description: '通过 CHoCH 锚定当前趋势起点，检测上升/下降/震荡市场结构',
  evaluate(candles, params, ctx) {
    const period = (params.period as number) ?? 14
    const swingMode = ((params.swingMode as string) ?? 'atr') as 'atr' | 'percent'
    const swingThreshold = (params.swingThreshold as number)
      ?? (params.baseAtrMult as number)
      ?? (swingMode === 'percent' ? 5 : 1.5)
    const minSwingSpan = (params.minSwingSpan as number) ?? 3
    const minPoints = (params.minPoints as number) ?? 4
    const emaPeriod = (params.emaPeriod as number) ?? 0

    // 参数合法性门禁
    if (!Number.isFinite(period) || period < 1) return null
    if (!Number.isFinite(swingThreshold) || swingThreshold <= 0) return null
    if (!Number.isFinite(minSwingSpan) || minSwingSpan < 1) return null
    if (!Number.isFinite(minPoints) || minPoints < 1) return null

    // 数据量门禁
    if (candles.length < period + minPoints) return null

    const atrMap = computeZigzagAtr(candles, period)
    const swings = zigzag(candles, atrMap, swingMode, swingThreshold, minSwingSpan)

    // ── CHoCH 锚定：找到最后一个趋势反转点 ──
    const lastCHoCHIndex = findLastCHoCH(swings)
    let currentSwings: Swing[]

    if (lastCHoCHIndex !== null) {
      // 触发点：CHoCH 前的反向极点
      const triggerIndex = lastCHoCHIndex - 1
      if (triggerIndex < 0) return null
      currentSwings = swings.slice(triggerIndex)
    } else {
      // 未找到 CHoCH → 退化为全量分析
      currentSwings = swings
    }

    // 数据量保护：切片后 swing 不足
    if (currentSwings.length < 3) return null

    const structure = buildStructure(currentSwings)
    const state = detectState(structure, minPoints)
    const verifiedState = confirmWithEma(state, candles, emaPeriod, ctx)

    // 置信度计算
    let bullish = 0
    let bearish = 0
    const recent = structure.slice(-Math.min(10, structure.length))
    for (const p of recent) {
      if (p.type === 'HH' || p.type === 'HL') bullish++
      if (p.type === 'LH' || p.type === 'LL') bearish++
    }
    const total = bullish + bearish
    const confidence = total > 0 ? Math.abs(bullish - bearish) / total : 0

    const stateLabel: Record<MarketState, string> = {
      uptrend: '上升趋势',
      downtrend: '下降趋势',
      range: '震荡区间',
    }

    const valueMap: Record<MarketState, number> = {
      uptrend: confidence,
      downtrend: -confidence,
      range: 0,
    }

    const emaInfo = emaPeriod > 0
      ? `，EMA${emaPeriod}验证${verifiedState === state ? '通过' : '降级为震荡'}`
      : ''

    return {
      factorId: 'market-structure-v2',
      value: valueMap[verifiedState],
      confidence: verifiedState === 'range' && state !== 'range' ? 0 : confidence,
      evidence: `${stateLabel[verifiedState]}（CHoCH锚定，看多:${bullish}, 看空:${bearish}，最近${Math.min(10, structure.length)}个结构点${emaInfo}）`,
      params: { period, swingMode, swingThreshold, minSwingSpan, minPoints, ...(emaPeriod > 0 ? { emaPeriod } : {}) },
      timestamp: Date.now(),
    }
  },
}
```

**验证**:
```bash
npx vitest run src/strategy-signal/strategy-runner/src/rules/builtin/market-structure-v2.test.ts
```

### 3.2 创建 `market-structure-v2.test.ts`

**文件**: `src/strategy-signal/strategy-runner/src/rules/builtin/market-structure-v2.test.ts`

测试用例覆盖：
- 下降趋势后 bullish CHoCH → 识别为当前上升结构
- 上升趋势后 bearish CHoCH → 识别为当前下降结构
- 无 CHoCH 时退化为全量分析
- 切片后 swing 不足 → 返回 null
- 参数非法 → 返回 null
- 数据不足 → 返回 null

---

## 4. 注册与集成

### 4.1 注册 v2 规则

**修改**: `src/strategy-signal/strategy-runner/src/rules/index.ts`

在 `registerBuiltinRules` 中增加 `registerRule(marketStructureV2Rule)`。

**验证**: `npx tsc --noEmit` 确保无类型错误

### 4.2 更新 README

**修改**: `src/strategy-signal/strategy-runner/README.md`

在内置规则表中增加 `market-structure-v2` 条目。

**验证**: 检查 markdown 表格格式正确

---

## 自检清单

- [ ] spec coverage：所有 spec 中的 Requirement 均有对应实现和测试
- [ ] type consistency：所有导出函数有完整 TSDoc，类型无 `any`
- [ ] backward compatibility：v1 规则行为不变，现有测试全过
- [ ] dedup：bos.ts 不再有私有 zigzag 实现
- [ ] `npx tsc --noEmit` 零错误
- [ ] `npx vitest run src/strategy-signal/strategy-runner/` 全绿
