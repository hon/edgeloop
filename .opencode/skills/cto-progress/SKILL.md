---
name: cto-progress
description: 当需要展示项目整体进度、变更状态、规范覆盖率时使用
category: code-quality-review
status: active
created: 2026-06-10
updated: 2026-06-18
---

# CTO 项目进度统计

## 数据源

### 1. inventory.json（颗粒度功能清单）

项目进度数据存储在 `dashboard/data/inventory.json`，包含：

```jsonc
{
  "features": [ /* 所有功能项，含 status/name/category/archLayer/testCases */ ],
  "categories": [ /* 6 个功能分类 */ ],
  "archLayers": [ /* 22 个架构层（对应 architecture-overview.md §3 目录树）*/ ],
  "summary": { /* 自动计算的汇总数据 */ }
}
```

每个 feature 通过 `archLayer` 字段关联到 `architecture-overview.md` 中定义的架构层：

```jsonc
{ "id": "scanner-backend", "archLayer": "strategy-signal/scanner", ... }
```

### 2. architecture-overview.md（架构层视图）

位于 `openspec/specs/global/architecture-overview.md`，提供两个关键数据源：

- **§3 目录树** — 每个目录的 emoji 状态标记（✅ 已实现 / 📋 计划中 / 🔲 占位）
- **§10 项目当前状态表** — 按架构层的状态总览

`cto-progress` 通过 `archLayers` 定义与这两个数据源保持引用一致。

## 步骤

### 1. 读取 inventory 展示进度总览

```bash
.opencode/skills/cto-progress/scripts/sync-inventory.ts status
```

或直接 JSON 读取关键指标：

```bash
# 完成率
cat dashboard/data/inventory.json | node -e "
const d = require('fs').readFileSync('/dev/stdin','utf-8');
const j = JSON.parse(d);
const s = j.summary;
const total = s.implemented + s.partial + s.planned;
console.log('已完成 ' + s.implemented + '/' + total + ' (' + Math.round(s.implemented/total*100) + '%)');
console.log('部分完成 ' + s.partial + ', 计划中 ' + s.planned);
console.log('测试 ' + s.testCases + ' 用例');
"
```

### 2. 按功能分类展示明细

```bash
.opencode/skills/cto-progress/scripts/sync-inventory.ts list [category]
```

分类可选值：infrastructure, plugin, backend, frontend, testing, package

### 3. 按架构层展示进度（新 — 整合 architecture-overview.md）

按 `architecture-overview.md` 的架构分层展示每层的覆盖状态：

```bash
.opencode/skills/cto-progress/scripts/sync-inventory.ts arch-status
```

- `✅` 该层所有关联 feature 已完成
- `🟡` 该层部分完成（显示已完成/总数）
- `📋` 该层有计划，但尚未实现
- `🔲` 占位模块（无关联 feature，对应 arch doc §3 目录树的 🔲）

### 4. 变更概览（关联 openspec）

```bash
# 活跃变更
ls -1 openspec/changes/ | grep -v archive | grep -v .DS_Store

# 已归档变更
ls -1 openspec/changes/archive/ | grep -v .DS_Store | wc -l
```

### 5. 一致性检查（新 — 防止 drift）

检查 inventory 与 architecture-overview.md 是否一致：

```bash
.opencode/skills/cto-progress/scripts/sync-inventory.ts check
```

检查内容：
- 未映射到架构层的 feature
- 有 feature 但 archLayer ID 不存在的无效引用
- 空架构层（无关联 feature 的占位模块）
- 输出提示手动验证 arch doc §10 状态表

### 6. 代码健康

```bash
# 全量测试
pnpm test
```

### 7. 更新 inventory（开发完成后）

```bash
.opencode/skills/cto-progress/scripts/sync-inventory.ts update <feature-id> implemented
```

## 展示格式

### 项目总览

显示 inventory summary + 活跃归档变更数。

### 分类明细

每个分类显示完成数/总数，以及每条功能的进度状态（✅ 🟡 ⬜）。

### 架构层覆盖

每层显示聚合状态（✅🟡📋🔲）+ 关联功能名 + 完成数。底部汇总已完成层数/总数。

### 一致性检查结果

列出 inventory ↔ architecture-overview.md 之间的不匹配项。

### 代码健康

全量测试结果。

## 维护指南

### 新增功能时

1. 在 `inventory.json` 的 `features[]` 中添加新条目
2. 设置正确的 `archLayer`（关联到 `archLayers[]` 中的某个 ID）
3. 如果新功能对应新的架构层，先在 `archLayers[]` 中定义该层，再同步更新 `architecture-overview.md` 的 §3 目录树和 §10 表

### 更新 architecture-overview.md 目录树时

同步检查 `inventory.json` 中对应 `archLayer` 的 feature 状态是否一致：
- `openspec/specs/global/architecture-overview.md` §3 的 `✅` ↔ inventory 中该层的所有 feature 为 `implemented`
- `📋` ↔ 存在 feature 且至少一个为 `planned`
- `🔲` ↔ 该层无 feature（占位）

## 技能引用

本 skill 包含以下文件：
- `scripts/sync-inventory.ts` — inventory 同步工具（status/update/list/arch-status/check）

## Gotchas

<!-- 暂无 Gotchas，knowledge-curator 将在相关 lesson 产生后自动填充 -->
