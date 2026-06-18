---
topic: "duration-formatting"
gotcha: "原始毫秒值直接 toFixed(1) 显示为"12214.5秒"对用户不友好，任何面向用户的耗时展示都应先经过 humanize 格式化"
related_skills: []
domain: "orchestration-ai"
lesson_number: 15
created: 2026-06-18
updated: 2026-06-18
---

# 面向用户的耗时必须 humanize 格式化

## 上下文

同步引擎的 Admin Dashboard 有两个地方展示同步耗时：
- `SyncOverview` — 快速同步完成后的结果提示语
- `ExchangeDetail` — 周期级同步操作的耗时显示

修复前，这两个组件直接将从后端返回的毫秒值转为秒数显示：

```typescript
`耗时 ${(res.duration / 1000).toFixed(1)}秒`
// 输出示例: "耗时 12214.5秒"
```

## 问题/现象

当同步耗时超过几分钟时，秒数显示变得非常不直观：

| 实际耗时 | 修复前显示 | 修复后显示 |
|---------|-----------|-----------|
| 3 分 52 秒 | `232.0秒` | `3分52秒` |
| 1 小时 2 分 3 秒 | `3723.0秒` | `1小时2分3秒` |
| 3 小时 23 分 52 秒 | `12214.5秒` | `3小时23分52秒` |

用户难以快速判断"12214.5秒"大致是多久，必须心算除以 3600。

## 根因分析

**核心问题**：在面向用户的展示层直接使用了机械的毫秒→秒换算，未做面向人的可读性转换。

```
错误假设：用户能理解任意大的秒数
事实：人类习惯"X小时Y分Z秒"的分层时间表示法，超过 2 位数的秒数就难以直观理解
```

后台 `sync-manager.ts` 其实已经有了 `formatDuration()` 函数，但前端组件没有复用或自行实现。

## 结论/方案

### 修复

在前端新增 `formatDuration(ms)` 函数，并替换所有原始秒数展示：

```typescript
function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  const parts: string[] = []
  if (hours > 0) parts.push(`${hours}小时`)
  if (minutes > 0) parts.push(`${minutes}分`)
  parts.push(`${seconds}秒`)
  return parts.join('')
}
```

调用处替换：

```typescript
// 修复前
`耗时 ${(res.duration / 1000).toFixed(1)}秒`

// 修复后
`耗时 ${formatDuration(res.duration)}`
```

### 设计原则

- **时间是人类感知的，不是机器计算的**：小数值显秒，大数值自动升格到"小时+分+秒"。
- **展示层应承担格式化责任**：后端接口应返回原始数值（单位明确），前端根据场景决定展示格式。
- **避免"看起来对"的近似**：`toFixed(1)` 给出了一位数精度，给人一种"准确"的错觉，但准确不等于可读。

### 关键代码文件

- `src/apps/admin/web/src/components/sync/SyncOverview.tsx` — `formatDuration()` + 替换调用
- `src/apps/admin/web/src/components/sync/ExchangeDetail.tsx` — `formatDuration()` + 替换调用

## 相关参考

- [sync-manager.ts 中的 formatDuration](../../src/data-storage/sync-engine/src/sync-manager.ts) — 后端已有相同功能的函数（格式略有不同）
- [Admin 后台 — 数据同步管理设计规范](../../openspec/specs/apps--admin--sync-management/spec.md)
