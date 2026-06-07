---
name: cto-progress
description: 项目进度统计与展示。当 CTO agent 需要展示项目整体进度、变更状态、任务完成率、规范覆盖率时使用。
---

# CTO 项目进度统计

## 数据源

项目进度数据存储在 `openspec/dashboard/inventory.json`，按以下结构组织：

```jsonc
{
  "features": [ /* 所有功能项，含 status/name/category/testCases */ ],
  "categories": [ /* 分类 */ ],
  "summary": { /* 自动计算的汇总数据 */ }
}
```

## 步骤

### 1. 读取 inventory 展示进度总览

用脚本快速获取摘要：

```bash
.opencode/skills/cto-progress/scripts/sync-inventory.ts status
```

或直接 JSON 读取关键指标：

```bash
# 完成率
cat openspec/dashboard/inventory.json | node -e "
const d = require('fs').readFileSync('/dev/stdin','utf-8');
const j = JSON.parse(d);
const s = j.summary;
const total = s.implemented + s.partial + s.planned;
console.log('已完成 ' + s.implemented + '/' + total + ' (' + Math.round(s.implemented/total*100) + '%)');
console.log('部分完成 ' + s.partial + ', 计划中 ' + s.planned);
console.log('测试 ' + s.testCases + ' 用例');
"
```

### 2. 按分类展示明细

```bash
.opencode/skills/cto-progress/scripts/sync-inventory.ts list [category]
```

分类可选值：infrastructure, plugin, backend, frontend, testing, package

### 3. 变更概览（关联 openspec）

```bash
# 活跃变更
ls -1 openspec/changes/ | grep -v archive | grep -v .DS_Store

# 已归档变更
ls -1 openspec/changes/archive/ | grep -v .DS_Store | wc -l
```

### 4. 代码健康

```bash
# 全量测试
pnpm test
```

### 5. 更新 inventory（开发完成后）

```bash
.opencode/skills/cto-progress/scripts/sync-inventory.ts update <feature-id> implemented
```

## 展示格式

### 项目总览

显示 inventory summary + 活跃归档变更数。

### 分类明细

每个分类显示完成数/总数，以及每条功能的进度状态（✅ 🟡 ⬜）。

### 代码健康

全量测试结果。

## 技能引用

本 skill 包含以下文件：
- `scripts/sync-inventory.ts` — inventory 同步工具（status/update/list）
