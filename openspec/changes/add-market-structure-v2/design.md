## Context

当前 `market-structure` 规则（v1）的数据流：
```
candles → computeZigzagAtr() → atrMap
       → zigzag() → swings[]
       → buildStructure() → structure[] (HH/HL/LH/LL)
       → detectState() → uptrend/downtrend/range
       → confirmWithEma() → 过滤假趋势
```

问题出在 `detectState`：取最近 10 个结构点，直接数看多/看空数量。当 500 根 K 线跨越多个趋势时，旧趋势的结构点会混入计数，稀释当前趋势的信号强度。

`bos.ts` 中重复实现了 `computeZigzagAtr` 和 `zigzag`（约 80 行），代码完全一致。

## Goals / Non-Goals

**Goals:**
- 实现 CHoCH 检测算法，从 Zigzag 摆动点中识别趋势反转
- 实现 v2 市场结构规则，以最后一个 CHoCH 为锚点分析当前趋势
- 消除 `bos.ts` 中的 zigzag 重复实现
- v1 规则行为不变，debug-routes 正常运作

**Non-Goals:**
- 不修改 v1 的 `detectState` 或 `buildStructure` 逻辑
- 不给 CHoCH 单独暴露为独立 rule（本变更中 CHoCH 是 market-structure-v2 的内部组件）
- 不增加新依赖

## Decisions

### 决策 1：CHoCH 检测算法

**方案**：从 swings 数组分离 highs 和 lows，检测连续 3 个同类型摆动点中的趋势反转模式。

**判定逻辑**：

**Bullish CHoCH**（下跌→上涨）：
```
条件 1：存在下降趋势（h[−3].price > h[−2].price，即前两个高点逐渐降低）
条件 2：当前高点 h[−1].price > h[−3].price（当前高点突破了第一个降低的高点）
```

**Bearish CHoCH**（上涨→下跌）：
```
条件 1：存在上升趋势（l[−3].price < l[−2].price，即前两个低点逐渐升高）
条件 2：当前低点 l[−1].price < l[−3].price（当前低点跌破了第一个升高的低点）
```

**选择理由**（替代方案）：
- ❌ **基于 StructurePoint 检测**：需要正确维护 `lastLH`/`lastHL` 指针，在多段趋势间切换时指针管理复杂
- ❌ **仅用 2 个同类型 swing**：无法区分「趋势中的正常回调」和「真正的趋势反转」
- ✅ **3 个同类型 swing**：两个降低 → 建立下降背景，一个突破 → 确认反转。这是最小可区分模式

**`findLastCHoCH` API**：只返回最后一个 CHoCH 的 swings 数组索引（或 null），以支持 v2 规则的「最近一个」需求。内部同时实现 `findCHoCHs`（返回全部）供未来扩展和调试使用。

### 决策 2：提取共享 zigzag 工具

**方案**：新建 `zigzag-utils.ts`，导出：
- `computeZigzagAtr()` — ATR 计算
- `zigzag()` — 摆动点检测
- `Swing` 接口 — 共用类型

**选择理由**：
- `bos.ts` 中已有完全相同的实现（约 80 行），消除重复
- v2 和 v1 需要相同的 zigzag 输入，不希望对摆动点检测逻辑做差异化

**迁移策略**：
1. 新建 `zigzag-utils.ts`，复制 market-structure.ts 的实现
2. `market-structure.ts` 的公有函数改为从 `zigzag-utils.ts` re-export（保持向后兼容）
3. `bos.ts` 删除私有实现，改为 import
4. `debug-routes.ts` 的 import 路径不变（仍从 market-structure.ts 导入）

### 决策 3：v2 规则的锚定流程

```
candles → zigzag() → swings[]
       → findLastCHoCH(swings) → lastCHoCHIndex | null
       ├─ 找到 CHoCH：
       │   triggerIndex = lastCHoCHIndex - 1  （CHoCH 前的反向极点）
       │   currentSwings = swings.slice(triggerIndex)
       │   → buildStructure(currentSwings) → detectState(...)
       └─ 未找到 CHoCH：
           → 退化为 v1 行为（全量 swings 分析）
```

**触发点（trigger point）** 的选择：
- Bullish CHoCH：CHoCH 发生在某个 high 摆动点上，其前一个 swing 是 low → 该 low 就是当前上升趋势的起点
- Bearish CHoCH：CHoCH 发生在某个 low 摆动点上，其前一个 swing 是 high → 该 high 就是当前下降趋势的起点

**数据量保护**：切片后若 swings < 3 → 无法形成有效结构 → 返回 `range`。

### 决策 4：文件结构

```
src/strategy-signal/strategy-runner/src/rules/builtin/
├── zigzag-utils.ts          # ← 新建，共享工具
├── choch.ts                 # ← 新建，findCHoCHs / findLastCHoCH
├── market-structure.ts      # ← 修改，re-export 共享工具
├── market-structure-v2.ts   # ← 新建，v2 规则
├── market-structure-v2.test.ts  # ← 新建
├── bos.ts                   # ← 修改，消除重复实现
└── ...
```

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| CHoCH 假突破：突破后立即反向 | 增加 `minSwingSpan` 参数，要求 CHoCH 后至少 1 个同向 swing 确认（可在后续版本加入，本版本先做基础检测） |
| 切片后结构点太少 | 返回 `range`，不做强行判定 |
| zigzag-utils 提取改动了 bos.ts 的行为 | 函数实现完全一致（字符级别），仅路径变化；bos 测试通过即验证 |
| debug-routes.ts 使用的 import 路径 | 采用 re-export 策略，debug-routes 从 `market-structure.ts` 导入的路径不变 |

## Open Questions

1. **CHoCH 确认门槛**：是否需要「CHoCH 后至少 1 个同向结构确认」？暂定不加入——先验证基础算法效果，确认门槛可在观察到假信号频率后再决策。
2. **EMA 验证是否保留**：v2 是否沿用 v1 的 `confirmWithEma`？暂时保留，作为可选参数。
