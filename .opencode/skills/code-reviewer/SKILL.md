---
name: code-reviewer
description: Use when code changes are ready for review after implementation — before merging to main or archiving a change. Use after security-scanner and arch-guardian have run. Use when TSDoc completeness, type safety, error handling, performance, and code style need systematic verification.
category: code-quality-review
status: active
created: 2026-06-11
updated: 2026-06-18
---

# 代码审查守门员

## 概述

对代码变更执行系统化的多维度审查，聚合 security-scanner 和 arch-guardian 的输出，加上 TSDoc、类型安全、错误处理、性能、代码风格的独立检查。核心原则：**每个维度有 checklist，每类问题有阻断规则**。

## 触发时机

- `/openspec-apply-change` 全部任务完成后，合并到 main 之前
- `/openspec-archive-change` 归档前强制运行
- 手动：用户说"代码审查"或"review"时

## 审查流程

### 1. 收集上下文

```bash
# 获取变更文件
git diff --name-only main...HEAD 2>/dev/null || git diff --name-only --cached

# 获取变更统计
git diff --stat main...HEAD 2>/dev/null || git diff --stat --cached
```

读取以下文件了解审查上下文：
- `AGENTS.md` — 项目约定规范（时间戳格式、交易对格式、命名规则等）
- 变更关联的 `openspec/changes/<name>/design.md`（如存在）
- 变更关联的 `openspec/changes/<name>/proposal.md`（如存在）

### 2. 聚合已有报告

在开始独立检查前，先查看是否已有安全扫描和架构扫描的输出：

- 如果本会话中 security-scanner 已运行，提取其报告中的 **CRITICAL 项**作为审查的 Critical 项
- 如果本会话中 arch-guardian 已运行，提取其报告中的 **ERROR 项**作为审查的 Critical/Important 项
- 如果尚未运行，不等待，直接进行独立检查（后续可手动补跑）

### 3. 逐维度检查（7 个维度 + 1 个条件维度）

详细逐项检查清单见 `references/review-checklist.md`。维度概览：

| # | 维度 | 级别范围 | 检查要点 |
|---|------|---------|---------|
| 1 | 安全审查（聚合） | Critical/Important | security-scanner CRITICAL/HIGH 项、新增 fetch 非 HTTPS |
| 2 | 架构边界（聚合） | Critical/Important | arch-guardian ERROR/WARN 项、文件放置层级 |
| 3 | TSDoc 完整性 | Important/Minor | 导出符号有 TSDoc + @param/@returns/@throws 标签完整 |
| 4 | 类型安全 | Important/Minor | any 使用、不安全断言、非空断言、unknown 守卫 |
| 5 | 错误处理 | Important/Minor | 空 catch、错误吞没、Promise 未 catch、throw 非 Error |
| 6 | 性能 | Important/Minor | 同步 I/O、RxJS 订阅泄露、循环内创建大对象 |
| 7 | 代码风格 | Important/Minor | 魔法数字、命名规范、交易对/时间戳/K线周期格式 |
| 8 | **设计合规**（UI 变更适用） | Important/Minor | 变更涉 UI 时，对照 DESIGN.md 检查色板变量、卡片阴影、间距网格、布局原则 |

> **维度 8 仅当变更涉及 UI 文件时执行**（`src/**/web/**`、`src/shared/ui/**`、`.tsx`/`.css`/`.html`）。
> 检查时加载 `taste-skill` 对照 `DESIGN.md` 逐条验证。检查清单见 `references/review-checklist.md#维度-8-设计合规ui-变更适用`。

### 4. 输出报告

```
## 代码审查报告

**变更范围：** N 个文件（+X −Y 行）
**审查时间：** <timestamp>
**关联变更：** <change-name>（如有）

---

### Critical（N 项）— 必须修复后才能合并

| 文件:行 | 维度 | 问题 | 建议 |
|----------|------|------|------|

### Important（N 项）— 强烈建议修复

| 文件:行 | 维度 | 问题 | 建议 |
|----------|------|------|------|

### Minor（N 项）— 建议修复

| 文件:行 | 维度 | 问题 | 建议 |
|----------|------|------|------|

### 审查总结

- TSDoc 覆盖：X/Y 个导出符号有完整 TSDoc
- 类型安全：N 个 any/as/! 使用
- 错误处理：N 个问题
- 性能：N 个问题
- 风格：N 个问题
- 设计合规（UI 变更）：N 个问题 / 不适用

### 聚合状态

- 安全扫描：已聚合 / 未运行
- 架构扫描：已聚合 / 未运行

### 合并建议

- 存在 Critical → 🔴 阻断合并
- 仅 Important + Minor → 🟡 可以合并，建议修复 Important 项
- 仅 Minor → 🟢 可以合并
- 全部通过 → 🟢 审查通过
```

### 5. 阻断规则

| 审查结果 | 行为 |
|----------|------|
| 存在 Critical 项 | **阻断合并**，必须修复后重新审查 |
| 存在 Important 项 ≥ 5 | **建议不合并**，列出待修复项后询问用户 |
| 存在 Important 项 < 5 | 允许合并，在报告中列出 |
| 仅 Minor 项 | 允许合并，在报告中列出 |
| 全部通过 | 静默通过 |

## 集成方式

在 `/openspec-apply-change` 的步骤 8（全部任务完成后）中插入：

```
全部任务完成 → pnpm build + pnpm test + pnpm lint → security-scanner → code-reviewer → 合并到 main
```

在 `/openspec-archive-change` 的步骤 2（检查 artifact 完成度）后插入最终审查：

```
openspec status → 安全扫描 → 代码审查 → 检查 task 完成度 → ...
```

## 项目专属检查（edgeloop）

基于 AGENTS.md 的约定规范。详细检查规则见 `references/project-conventions.md`。

## Gotchas

详见 `references/common-miss-patterns.md`。

- 追溯审查发现已经合并的代码中 Mutex::lock().unwrap() 可能导致生产环境 panic，审查链在任何阶段都不可跳过（from lesson-034）
- 基础类型包若 `declare module` 了未声明的第三方类型（如 `declare module 'fastify'`）→ tsup DTS 构建失败 → 下游全部 TS7016 连锁；根 `tsc --noEmit` 是伪门禁，根 typecheck 须 `pnpm build && pnpm -r --no-bail typecheck`（from lesson-051）

## 参考文件

以下文件包含详细内容，模型在需要时自行读取：

| 文件 | 用途 |
|------|------|
| `references/review-checklist.md` | 7 维审查逐项检查清单 |
| `references/project-conventions.md` | 项目专属约定检查规则 |
| `references/common-miss-patterns.md` | 常见遗漏模式与对策 |
