## Context

`Sidebar` 组件用 `isActive(path)` 判定导航项高亮，原实现为 `location.pathname.startsWith(path)`。当存在父子路径前缀重叠（如 `/summary` 与 `/summary/templates`）时，子路由会同时命中父级路径的匹配条件，造成多个导航项同时高亮。用户实际观察到进入模版列表页时「总结列表」被错误高亮。

## Goals / Non-Goals

**Goals:**
- 段边界匹配，避免前缀重叠误判。
- 保持「总结列表」(`/summary`) 对 `/summary/create`、`/summary/:id/edit` 等子操作的正常高亮。

**Non-Goals:**
- 不重构 Sidebar 整体（如引入 react-router `useMatch`），仅修正匹配逻辑。

## Decisions

### D1. 用 `pathname === path || pathname.startsWith(path + '/')` 替代 `startsWith(path)`
**Why**：`/summary` 对 `/summary/templates` 不再误匹配，同时保留对 `/summary/xxx` 子路径的匹配；改动最小、语义清晰。
**Alternatives**：`react-router` 的 `useMatch`/`NavLink` 自带 end 选项——需改写整个 Sidebar 渲染结构，超出本修复范围，否决。

## Risks / Trade-offs

- [Risk] 若未来出现 path=`/summary` 既作列表又需精确匹配 `/summary` 本身以外的场景 —— 当前无此需求，`startsWith(path + '/')` 已覆盖。

## Migration Plan

1. 改 `isActive`。
2. 加回归测试。
3. 跑 crypto-ui 测试 + tsc。
4. 合并归档。

## Open Questions

- _(无)_
