---
topic: "docker-infrastructure-down"
gotcha: "Docker 升级、重启或 Docker Desktop 异常退出后，之前 running 的容器不会自动重启。所有依赖 Docker 容器的基础设施（PostgreSQL、TimescaleDB）都会不可用，但本机进程（Node 服务）仍在运行，形成"服务在跑但数据不可用"的静默故障状态。启动项目前应执行 `docker compose ps` 确认容器状态。"
related_skills: []
domain: "orchestration-ai"
lesson_number: 27
created: 2026-06-25
updated: 2026-12-31
---

# 基础设施依赖不可用时的错误传播与故障排查

## 上下文

edgeloop 项目依赖 Docker 容器运行 PostgreSQL + TimescaleDB。本次故障始于 Docker Desktop 升级——升级后之前运行的容器全部停止，但主机上各 Node.js 服务进程（Orchestrator、Scanner、Strategy Runner）仍在运行，形成「服务在跑，数据不可用」的静默故障状态。

## 症状

### 第一层表现（用户可见）
- Scanner 页面「开始扫描」→ `❌ 数据源不可用: Orchestrator 返回错误: 500 Internal Server Error`
- Orchestrator 返回 500：`{"error":"数据库查询失败: "}`（错误信息为空字符串）
- `GET /api/v1/market/symbols?source=OKX` 返回 500，但 `GET /health` 返回 200（服务在跑）

### 第二层表现（隐蔽故障）
- 启动 Docker PG 后，Scanner 扫描仍然返回 `matched: 0`
- Orchestrator 的 market symbols 端点恢复正常，Strategy Runner 的 `/api/one-shot` 却静默失败
- Runner 的 `/health` 也返回 200，看似正常
- Scanner 逐标的调用 Runner，每个都 catch 后 `console.warn` 继续循环，不报错给用户

## 根因链条（双重故障）

### 故障 ①：Docker 升级后容器未启动
Docker Desktop 升级后，已创建的容器（`edgeloop-postgres`）不会自动 rebuild 或 restart。`docker compose up -d` 后容器虽然启动，但 `docker compose down -v` 会清空数据卷——如果 PG 使用绑定挂载而非数据卷，升级 Docker 后需要手动启动容器。

### 故障 ②：Strategy Runner 的 .env 路径错误（隐蔽故障放大器）
即使 Docker PG 已经启动，Strategy Runner 的 `.env` 加载路径少了一级 `../`：
```
../../../../.env → src/.env（不存在）
../../../../../.env → 项目根目录 .env（正确）
```
导致 `DATABASE_URL=postgres://ta:ta_dev@localhost:5433/edgeloop` 未生效；当时 Runner 会回退到源码内硬编码默认 `localhost:5432`，连接到本机系统 PG（无 `ta` 角色），所有 one-shot 请求返回 `role "ta" does not exist`，但 Scanner 代码 catch 后仅 `console.warn`，不报错。

> **现状（2026-12-31 起）**：所有 `DATABASE_URL || 'postgres://...'` 明文回退已移除（change `fix-stale-tests-and-db-security`，规范见 `openspec/specs/global--database-url-config/spec.md`）。Runner 缺 `DATABASE_URL` 时记录 warn 并跳过 DataStore 初始化（不回退默认凭据），`/api/one-shot` 不可用但 `/health` 等路由正常；orchestrator 启动与 sync-engine CLI 缺 `DATABASE_URL` 直接报错。

### 故障 ③：postgres.js 空 message 问题
postgres.js 在 TCP 连接被拒绝时（`ECONNREFUSED`），抛出的 Error 对象可能 `message` 属性为空字符串。代码中：
```typescript
const message = error instanceof Error ? error.message : '查询失败'
```
`""` 是 falsy 但 `instanceof Error` 分支先匹配，导致最终错误信息为空白。

## 方案

### ① 错误详情只进服务端日志，客户端统一通用文案（2026-12-31 更新）
旧实现 `formatDbError()` 会把 `err.message` 原样回传客户端（`if (err.message?.trim()) return err.message` 分支）——等于把数据库主机/端口/内部错误暴露给无鉴权的 `/api/v1/market/symbols`。该函数已整段删除，现在 `catch` 只做两件事：

```typescript
const err = error as NodeJS.ErrnoException
// 该路由无鉴权，不回传任何数据库细节（err.message、主机、端口）
console.error('[market] 数据库查询失败:', { code: err.code, message: err.message })
return reply.status(500).send({ error: '数据库查询失败: 数据库连接或查询异常，请检查 PostgreSQL 是否正常运行' })
```

排查连接问题改看服务端日志里的 `code` / `message`（如 `ECONNREFUSED`），不再依赖响应体。

### ② 错误信息传播链修复（已修复）
Scanner 端 `getAvailableSymbols()` 现在读取 Orchestrator 的 JSON 错误响应体，将错误信息透传给用户，而非仅透传 HTTP status code。（该消息现在是固定通用文案，见 ①）

### ③ .env 路径修正（已修复）
Strategy Runner 的 dotenv 加载路径从 `../../../../.env` 修正为 `../../../../../.env`，确保 `DATABASE_URL` 等环境变量从项目根 `.env` 文件正确加载。

## 预防（运营层面）

1. **启动前检查**：运行 `pnpm dev` 或 `pnpm start` 之前，先执行 `docker compose ps` 确认 PG 容器在运行
2. **Docker 升级后**：升级 Docker Desktop 后，手动检查 `docker compose ps`，容器大概率被停止
3. **健康检查套路**：当 `GET /health` 返回 200 但业务接口返回 500 时，优先怀疑基础设施不可用（数据库、下游服务）
4. **多服务排查**：如果第一层服务恢复后问题仍在，检查下游依赖服务是否也连到了正确的数据库——"服务在跑"不等于"服务配置正确"

## 关联

- [lesson-026](lesson-026-postgres-js-max-parameters-exceeded.md) — postgres.js 的另一个非显而易见行为
- [lesson-017](lesson-017-pg-migration-implementation-gotchas.md) — PG 迁移中的 Docker 端口与配置陷阱
