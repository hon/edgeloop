---
title: 单资源路由的 owner 过滤不可与存在性检查合并返回 404
topic: api-authz-ownership
related_skills: [cto-orchestrate, arch-guardian]
gotcha: 用 WHERE id AND owner_id 过滤后统一返回 404，会掩盖越权访问，使越权 403 测试无法成立——必须拆为「记录不存在→404」+「记录存在但 owner 不匹配→403」
date: 2026-07-17
domain: trading-auth
---

# 单资源路由的 owner 过滤不可与存在性检查合并返回 404

## 上下文

Phase C 鉴权下沉：trading 服务的 summary 路由需从「开发模式单用户」升级为「多用户隔离」。
原实现用 `SELECT * FROM summaries WHERE id = :id AND trader_id = :userId`，
若结果为空统一返回 404（「总结不存在」）。

## 问题

这种写法**无法区分两种语义截然不同的失败**：
- 资源确实不存在（id 错误）→ 应 404
- 资源存在，但不属于当前用户（越权访问）→ 应 403

结果：越权攻击与「查不存在的资源」表现完全一致，安全隔离形同虚设，
且任何针对越权的 403 测试用例都无法通过（因为代码根本没有 403 分支）。

## 根因

把「存在性」和「所有权」两个正交的判定合并进同一条 SQL WHERE 子句，
用单一状态码（404）表达两种业务语义。

## 方案

拆成两步：
1. 先按 `id` 查记录（不含 owner 过滤）：`SELECT id, trader_id FROM summaries WHERE id = :id`
2. 记录为空 → 404（不存在）
3. 记录存在但 `trader_id !== request.user.userId` → 403（越权）

```ts
const rows = await sql`SELECT id, trader_id FROM summaries WHERE id = ${id}`
if (rows.length === 0) return reply.status(404).send({ error: '总结不存在' })
if (rows[0].trader_id !== traderId) return reply.status(403).send({ error: '无权访问该总结' })
```

列表类路由（GET /summary?trader_id=）仍可用 owner 过滤（只返回自己的），
因为列表不存在「越权看别人列表」的概念——用户本来就只看自己的。

## 关联

- `src/services/trading/server/summary.ts` — 模板/总结 CRUD 路由的 403 分支
- `openspec/changes/summary-auth-hardening/` — Phase C 鉴权下沉变更
- lesson-024（vite-workspace-resolution）— 同变更的构建侧环境陷阱
