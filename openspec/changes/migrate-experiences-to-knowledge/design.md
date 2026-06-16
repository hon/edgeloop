# Design: migrate-experiences-to-knowledge

## Context

`.opencode/experiences/` 存储了项目 11 条实战经验，按 `YYYY-MM-DD-<description>.md` 格式组织。`knowledge/lessons/` 已搭建但为空。迁移的目标不是简单拷贝，而是将经验升级为领域关联的知识条目。

## Goals / Non-Goals

**Goals:**
- 11 条经验按话题分类写入 `lessons/lesson-index.md`，每条标注关联领域
- `knowledge/INDEX.md` 5 个领域条目的「已知陷阱」从"待积累"更新为实际链接
- `.opencode/experiences/INDEX.md` 改为重定向页
- `AGENTS.md` 同步更新

**Non-Goals:**
- 不删除原始 experience 文件（保留作为详细参考）
- 不改变经验的内容结构

## Decisions

### 决策 1：lesson-index.md 按话题分组，而非按日期

原因：`knowledge/lessons/` 的目标是"按话题查找"，而非"按时间浏览"。每个条目增加"关联领域"字段，与 INDEX.md 领域条目形成双向链接。

### 决策 2：AGENTS.md 路径更新

原路径：`.opencode/experiences/INDEX.md`  
新路径：`knowledge/lessons/lesson-index.md`

会话启动步骤 4 改为指向新位置。同时保留步骤 5 的 `knowledge/INDEX.md` 加载（已在 integrate-knowledge-layer 中完成）。

### 决策 3：领域映射

| 经验 | 关联领域 |
|------|---------|
| node-fetch-proxy-env, proxy-connection-reuse | 行情数据 |
| network-retry-in-scanner | 策略信号 |
| external-api-smoke-test | 数据管道 |
| callback-to-promise-status-loss, react19-act-settimeout-test, useref-staleness-pattern, orchestrator-foundation-http-not-grpc | 编排与AI |
| decorator-retry-pattern, tsup-dts-types-node, worktree-merge-lost-changes | 架构总览（跨域） |

## Risks

| 风险 | 缓解 |
|------|------|
| 经验内容在迁移过程中失真 | 保留摘要格式（场景/问题/原因/方案），不重写原始内容 |
| 领域映射不够精确 | 每条经验标注主领域 + 可选副领域 |
