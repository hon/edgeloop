---
name: cto-progress
description: 项目进度统计与展示。当 CTO agent 需要展示项目整体进度、变更状态、任务完成率、规范覆盖率时使用。
---

# CTO 项目进度统计

按以下步骤收集数据并展示项目进度看板。

## 数据收集步骤

### 1. 变更概览

```bash
# 活跃变更
openspec list --json

# 已归档变更
ls -1 openspec/changes/archive/ 2>/dev/null | wc -l
```

### 2. 活跃变更详情

对每个活跃变更，读取 tasks.md 统计完成情况：

```bash
# tasks.md 中的总任务数（含子任务）
grep -c '\[ \|\[x' openspec/changes/<name>/tasks.md 2>/dev/null || echo 0

# 已完成任务
grep -c '\[x\]' openspec/changes/<name>/tasks.md 2>/dev/null || echo 0
```

### 3. 规范概览

```bash
# 所有 specs
openspec list --specs

# spec 文件统计
find openspec/specs -name 'spec.md' | wc -l
```

### 4. 代码健康

```bash
# 测试结果
pnpm -r test 2>&1 | tail -5

# 构建检查
cd packages/core-types && npx tsup 2>&1 | tail -3
```

## 展示格式

### 项目总览

显示活跃/归档变更数、总任务完成率。

### 活跃变更明细

对每个活跃变更显示名称、进度条、任务数。进度条格式：

```
████████░░ 80%
```

使用已完成任务数 / 总任务数计算。

### 规范覆盖

显示已定义的 capability 列表。

### 代码健康

显示测试用例数和通过率。
