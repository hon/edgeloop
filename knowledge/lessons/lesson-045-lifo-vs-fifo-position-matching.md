---
title: LIFO vs FIFO 持仓匹配必须对照交易所展示语义验证，而非假设
topic: position-matching-semantics
related_skills: [cto-orchestrate, knowledge-curator]
gotcha: OpenSpec 设计文档写的 FIFO 可能是错的——推演其例子会发现与用户期望的 OKX 展示矛盾，必须以实际平台逐行展示为准选 LIFO/FIFO，并反向修正 spec
date: 2026-07-19
---

# lesson-045：LIFO vs FIFO 持仓匹配必须对照交易所展示语义验证

## 上下文

修复 `round-trip-settler` 缺失交易 bug（与 OKX 历史订单页对账少 6 笔）。设计阶段在 `design.md` / `spec.md` 中**写定为 FIFO 账本**，理由是「每次平仓闭合即一笔，与平台逐行对应」。

## 问题

实施时发现一个致命矛盾：设计文档的 FIFO 推理在数学上是**自相矛盾的**。

复现数据 VIRTUAL-USDT 7/18「开181→开170→平170→平181」：

- **FIFO（设计文档声称的算法）**：平170 冲抵最早开仓 o1(181)，残留 o1(11)+o2(170)；后续平181 冲抵 o1(11)+o2(170)，**合并为 1 笔**（exit=21:41）。→ **丢失 16:05 那笔**，而这正是本次 bug 的表现。
- **LIFO（实际实现）**：平170 冲抵最近开仓 o2(170) 完整闭合 → RT#1 exit=16:05；平181 冲抵 o1(181) → RT#2 exit=21:41。→ **2 笔**，与用户粘贴的 OKX 逐行 2 笔完全一致。

设计文档第 56 行甚至声称「FIFO 拆为 2 笔」，但按 FIFO 推导实际只能得 1 笔——文档推理错了，却没人在写代码前验算。

## 根因

1. **spec/design 的算法选择未经实例推演**：FIFO 在「对称等量交错」（开A→开B→平B→平A）下不会拆成多笔，只有 LIFO 会。文档作者凭直觉写了 FIFO + 一句错误的「拆为 2 笔」结论。
2. **验收标准锚定错对象**：应以「OKX 历史订单页逐行展示」为真相源，而非抽象「每次平仓一笔」的直觉。OKX 按平仓事件逐行展示，且「最近开仓被平」是 LIFO 语义。

## 方案

- 实现采用 **LIFO 持仓账本**（栈，栈顶=最近开仓），并用 5 个测试钉死关键 case（交错拆 2 笔 / BNB fill_sz 偏小 / BTC 容差归零 / u_time NULL / 幂等）。
- **反向修正 spec/design/tasks**：把全文中 FIFO 描述改为 LIFO，并补上 VIRTUAL 7/18 的完整推演，说明「为何 LIFO 而非 FIFO」——让文档与代码一致，而非留一个矛盾的 spec 等后人踩坑。
- 验收以「本地 DB 重跑后 `round_trips` 笔数 = OKX 历史订单页笔数」为准（tasks 4.2 / 4.3）。

## 复用要点

- **任何「账本/匹配/分组」类算法，spec 里写的 FIFO/LIFO/合并策略都必须用设计给的具体例子手推一遍**，确认推导结果与期望输出一致。文档里的「拆为 N 笔」结论极可能是错的。
- **对账类需求的真相源是外部平台的实际展示**，不是内部抽象语义。先把 OKX/Binance 历史页的逐行口径搞清楚，再反推算法。
- **代码与 spec 矛盾时，先验算哪边对，再统一**——本例 spec 错、代码对，应改 spec 而非改代码将错就错。

## 关联

- Bug 模式：[BUG-011](../bugs/pattern-index.md#bug-011单一净值游标无法处理交错开平仓--fill_sz-回退不可靠--浮点残差阻断归零)
- 修复变更：[fix-roundtrip-settler-missing-trades](../../openspec/changes/archive/2026-07-19-fix-roundtrip-settler-missing-trades/)
