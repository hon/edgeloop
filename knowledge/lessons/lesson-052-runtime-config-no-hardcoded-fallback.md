---
topic: "env-config-fail-fast"
gotcha: "运行时服务读配置时用 `process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'` 兜底，会把明文凭据写死进源码，且生产漏配时静默连到本地默认库；应改为 `const url = process.env.X; if (!url) throw new Error('缺少环境变量 X')`，缺失行为按服务定位区分（启动 fail-fast / 路由返回 500 / 降级跳过依赖并 warn）。"
related_skills: ["security-scanner", "error-handling-guide"]
domain: "orchestration-ai"
lesson_number: 52
created: 2026-12-31
updated: 2026-12-31
---

# 运行时配置缺失不得回退到源码内硬编码默认值

## 上下文

change `fix-stale-tests-and-db-security` 清理安全扫描留下的 2 项 MEDIUM，外加把 4 处陈旧测试拉回当前契约。

## 问题

- 4 个运行时入口（`orchestrator/src/index.ts`、`routes/admin.ts` 3 处、`sync-engine/src/cli.ts`、`strategy-runner/src/server/index.ts`）均写成：

  ```typescript
  const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
  ```

- `routes/market.ts` 的 500 响应把 `err.message` / 主机 / 端口原样回传，而该路由**无鉴权**。
- 全仓 `pnpm -r --no-bail test` 长期有 4 个红（信号 mock 仍用 `ruleId`、admin 测试 mock 仍导入已删的 `DuckDBWriter`、market symbols 断言少了 `name`、v2 fallback 文案）——陈旧红灯掩盖真实回归。

## 根因

- 「缺配置就用默认值」的便利写法把 **凭据** 和 **环境假设** 一并写进源码：漏配 `DATABASE_URL` 时不是报错，而是静默连到本机 `localhost:5432`，表面能跑、实际连错库。这类 MEDIUM 不会被功能测试发现，只能靠安全扫描或显式规范约束。
- 错误详情回传是「让前端更好调试」的顺手写法，忽略了无鉴权路由的暴露面。
- 测试漂移的根因是契约变更（字段 `/` mock 实现 `Writer` / 响应新增 `name` / 规则语义调整）时只改了源码与 spec，测试靠「改断言」追赶，长期无人认领就沉淀为常红。

## 方案

1. **统一缺失行为（写进 `global--database-url-config` spec）**：
   - 启动期必需：orchestrator `createDbWriter()` 抛错 → 启动失败；sync-engine CLI 抛出、进程非零退出。
   - 请求期必需：admin 同步路由把 `pgUrl` 取值移进 `try` 块，缺失 `throw`，由既有 `catch` 返回：`/sync/run`、`/sync/run-auto` 为 HTTP 500；`/sync/run-stream` 已是 200 的 SSE 流，推送 `event: complete` 且 `status: 'error'`。**锁必须在 catch/finally 释放**，否则下一次请求被 409 卡死。
   - 可降级：strategy-runner 缺 `DATABASE_URL` 时 `app.log.warn` 并跳过 `new DataStore(pgUrl)`，`/api/one-shot` 不可用，其余路由与 `/health` 正常。
2. **500 不回传内部错误**：`catch` 只 `console.error('[market] 数据库查询失败:', { code, message })`，响应固定通用文案。删掉了此前带 `if (err.message?.trim()) return err.message` 分支的 `formatDbError()`（见 lesson-027）。
3. **空测试套件不算失败**：无测试文件的包（`shared/auth`）在 `vitest.config.ts` 配 `passWithNoTests: true`，或 package.json `test` 脚本加 `--passWithNoTests`（`apps/a-shares/server`、`apps/crypto/server`）。
4. **陈旧测试对齐契约**（不要靠删断言过关）：信号 mock 用 `factorId`/`factorName`/`value`；admin 测试 mock `Writer` 并 `setDb()` 注入 health 用的 db、sync 用例显式设/还原 `DATABASE_URL`；market 断言 `name` 透传与回退、500 不含原始 message；v2 断言「无 CHoCH 保守返回震荡区间」；时段相关用 `vi.useFakeTimers` 固定 18:00+08:00。

## 预防

- 读环境变量时默认没有兜底值：`const x = process.env.X; if (!x) throw ...`；确实需要默认值的（端口、URL）用非敏感值。
- 无鉴权路由的 `catch` 不回传 `err.message`，只记服务端日志。
- 看到 4+ 个长期红灯的测试套件先判断「契约漂移 vs 真实回归」：查对应 spec / 最近改动该源码的提交，再动测试。

## 关联

- [lesson-027](lesson-027-postgres-js-empty-message-on-connection-failure.md) — 同一路由的连接失败错误处理历史（旧 `formatDbError` 已删）
- [lesson-019](lesson-019-silent-data-flow-block.md) — 配置未沿调用链传递导致的静默故障
- 规范：`openspec/specs/global--database-url-config/spec.md`
