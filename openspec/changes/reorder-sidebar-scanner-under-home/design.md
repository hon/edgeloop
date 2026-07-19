## Context

导航栏顺序由 `Sidebar.tsx` 的 `navItems` 常量数组决定，渲染顺序即数组顺序。用户希望把「扫描器」提到更靠前的位置（紧跟「首页」）。

## Goals / Non-Goals

**Goals:**
- 「扫描器」置于「首页」正下方（数组第 2 项）。

**Non-Goals:**
- 不改动任何路由、不增删导航项、不调整其他项相对顺序。

## Decisions

### D1. 仅调整 navItems 数组顺序
**Why**：导航项顺序完全由数组顺序驱动，移动数组元素即可，零逻辑改动。
**Alternatives**：无更优方案。

## Risks / Trade-offs

- 无实质风险。

## Migration Plan

1. 移动 navItems 中「扫描器」到「首页」之后。
2. 跑 Sidebar 测试 + 全量测试。
3. 合并归档。

## Open Questions

- _(无)_
