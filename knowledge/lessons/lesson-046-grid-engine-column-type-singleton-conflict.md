# lesson-046 — GridEngine 自定义列类型跨页模块级单例，同名复用会语义冲突

- **topic**: grid-engine-column-type
- **领域**: crypto-ui
- **日期**: 2026-07-19

## 上下文

edgeloop 前端用 GridEngine `TableView` 渲染列表页。自定义列类型（如 `summary-actions`）通过
`registerColumnType()` 注册到**模块级单例 `Map`**（`src/shared/grid-engine/src/registry/ColumnTypeRegistry.ts`）。
`registerColumnType` 对已存在类型**抛错**，因此业务代码普遍用 `isColumnTypeRegistered()` 守卫避免重复注册。

## 问题

`/summary/templates` 列表页已注册 `summary-actions`（renderer = 编辑链接 + 删除按钮）。
实现 `/summary` 列表页时，最初设想「复用 `summary-actions`，用守卫跳过注册」——但列类型注册表
是**跨页面共享的单例**：若 templates 页先加载，本页守卫跳过注册后，会误用 templates 页的
renderer（带删除按钮、缺查看链接），违背 spec「列表行操作 = 查看 + 编辑」。

根因：`isColumnTypeRegistered` 守卫只能防「重复注册抛错」，不能防「同名类型语义被先加载页劫持」。
同名 = 同 renderer，与加载顺序强相关，不可控。

## 解决方案

**每个列表页注册独立列类型名**，即使语义相近。本例注册 `summary-list-actions`（查看 + 编辑，无删除），
与 templates 页的 `summary-actions` 互不干扰。守卫改为 `isColumnTypeRegistered('summary-list-actions')`。

判定口诀：列类型注册表是全局单例 → **同名即同实现，跨页复用 = 把渲染控制权交给加载顺序**。
语义不同的行操作，必须取不同类型名，不要图省事复用。

## 关联

- `src/apps/crypto/web/src/pages/summary/SummaryListPage.tsx`（注册 `summary-list-actions`）
- `src/apps/crypto/web/src/pages/summary/SummaryTemplateListPage.tsx`（注册 `summary-actions`）
- 变更 `refactor-summary-list-to-grid-table` design.md D2 决策
