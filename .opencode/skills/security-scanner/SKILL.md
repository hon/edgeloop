---
name: security-scanner
description: Use when code changes need security review before merging. Use during /openspec-apply-change task completion or before PR merge.
category: code-quality-review
status: active
created: 2026-06-11
updated: 2026-06-18
---

# 安全扫描器

## 概述

对代码变更执行系统化的安全漏洞扫描。核心原则：**宁可多报不漏报，CRITICAL 项必须阻断**。

## 触发时机

- `/openspec-apply-change` 每个任务完成后自动运行
- `/openspec-archive-change` 归档前强制运行
- 手动：用户说"安全扫描"或"检查安全问题"时

## 扫描流程

按以下顺序逐类别扫描，每个类别独立输出结果：

### 1. 获取变更文件

```bash
git diff --name-only HEAD~1 2>/dev/null || git diff --name-only --cached
```

若无法获取 git diff，退化为扫描用户指定的文件或目录。

### 2. 逐类别扫描

对每个变更文件，按以下 6 类依次检查：

#### 类别 1: 硬编码凭证 (CRITICAL)

搜索以下模式：

| 模式 | 正则 / 特征 | 严重级别 |
|------|------------|---------|
| AWS Access Key | `AKIA[0-9A-Z]{16}` | CRITICAL |
| AWS Secret Key | 行同时含 `SecretAccessKey`/`secretAccessKey` 和长字符串值 | CRITICAL |
| GitHub Token | `ghp_[0-9a-zA-Z]{36}` / `github_pat_` | CRITICAL |
| Stripe Live Key | `sk_live_[0-9a-zA-Z]{24,}` | CRITICAL |
| Stripe Test Key | `sk_test_` — 降级为 HIGH | HIGH |
| Slack Bot Token | `xoxb-[0-9]+-[0-9]+-[a-z0-9]+` | CRITICAL |
| 通用 API Key 赋值 | `(apiKey\|api_key\|API_KEY\|secretKey\|secret_key)\s*[:=]\s*['"][^'"]{8,}['"]` 且值非 `process.env` | CRITICAL |
| JWT Secret | `(jwtSecret\|JWT_SECRET\|jwt_secret)\s*[:=]\s*['"][^'"]+['"]` | CRITICAL |
| 私钥 (PEM) | `-----BEGIN (RSA\|EC\|DSA\|OPENSSH) PRIVATE KEY-----` | CRITICAL |
| 私钥 (Base64) | `(privateKey\|PRIVATE_KEY)\s*[:=]\s*['"][A-Za-z0-9+/=]{40,}['"]` | CRITICAL |
| API Key 在 URL 中 | `[?&](api_key\|apikey\|key\|token)=[^&\s'"]+` | HIGH |
| Exchange API Key | `(ALPACA\|OKX\|BINANCE\|COINBASE)_(API_KEY\|SECRET\|PASSPHRASE)\s*[:=]\s*['"]` | CRITICAL |

**规则**：
- 若值的右侧是 `process.env.XXX`、`env('XXX')`、`config.get('XXX')`，视为安全，不告警
- 若值包含 `EXAMPLE`、`test`、`placeholder`、`xxx` 等字样，降级为 MEDIUM
- 若值为空字符串 `""` 或 `''`，不告警

#### 类别 2: 敏感数据日志泄露 (HIGH)

搜索 `console.log`、`console.debug`、`console.error`、`console.warn`、`logger.info`、`logger.debug`、`logger.error`、`logger.warn` 调用中是否包含敏感变量名：

| 敏感字段 | 特征 |
|----------|------|
| 密码 | `password`, `passwd`, `pass`, `pwd` |
| Token | `token`, `accessToken`, `refreshToken`, `bearer` |
| API Key | `apiKey`, `api_key`, `apikey`, `secretKey`, `secret` |
| 私钥 | `privateKey`, `private_key`, `pem` |
| 数据库凭据 | `connectionString` 含密码, `dbPassword` |
| 完整错误对象 | `error: err`, `error: e` (应只记录 `err.message`) |

**规则**：
- 若仅使用 `password: '[REDACTED]'` 或 `${token.substring(0,4)}***` 等脱敏写法，不告警
- 若变量名出现在 `logger.info({ symbol, quantity })` 中且不涉及以上字段，不告警

#### 类别 3: 未认证 API 路由 (HIGH)

针对 Fastify 路由文件（`*.routes.ts`、`*routes.ts`、`*controller.ts`），检查：

- `app.post(`, `app.get(`, `app.put(`, `app.delete(`, `app.patch(` 调用
- 若第二个参数直接是 handler 函数（非 options 对象），标记为**缺少认证**
- 若第二个参数是 options 对象，检查是否包含 `preHandler` 或 `preValidation` 且内部有认证函数
- 交易相关路由（含 `order`、`trade`、`position`、`account`、`balance`）若缺少认证，升级为 CRITICAL
- 管理路由（含 `admin`）若缺少认证 + 缺少 `requireAdmin` 鉴权，升级为 CRITICAL

**规则**：
- 公开路由（含 `public`、`health`、`ping`、`docs` 路径）不告警
- 若路由 options 含 `config: { public: true }`，不告警
- 同时检查是否缺少速率限制（`rateLimit` 配置）→ MEDIUM

#### 类别 4: 环境变量泄露到前端 (MEDIUM)

针对前端文件（`*.tsx`、`*.jsx`、`web/` 目录、`*.component.ts`）：

搜索 `process.env.` 引用，排除：
- `VITE_` 前缀变量 → 安全，不告警
- `NEXT_PUBLIC_` 前缀 → 安全，不告警
- `PUBLIC_` 前缀 → 安全，不告警
- `NODE_ENV` → 安全，不告警

所有其他 `process.env.XXX` 在前端文件中标记为 MEDIUM。

额外检查：
- `INTERNAL_WS_URL`、`DATABASE_URL`、`REDIS_URL`、`PRIVATE_` 等明显不该出现在前端的变量 → 升级为 HIGH
- 包含 `KEY`、`SECRET`、`TOKEN`、`PASSWORD` 的变量 → 升级为 CRITICAL

#### 类别 5: SQL/NoSQL 注入风险 (HIGH)

搜索以下模式：

| 模式 | 说明 |
|------|------|
| `` `SELECT ${...}` `` / `` `INSERT ${...}` `` / `` `UPDATE ${...}` `` / `` `DELETE ${...}` `` | 模板字符串拼接 SQL |
| `` `... WHERE ... = '${...}'` `` | WHERE 子句拼接 |
| `"SELECT " + var` / `'SELECT ' + var` | 字符串拼接 SQL |
| `.query('...' + var` | 拼接传入 query 方法 |

**规则**：
- 若使用参数化查询（`?` 占位符 + 单独传参 或 `$1` `$2`），不告警
- 若使用 ORM 的安全方法（`findOne({ where: { id } })`），不告警
- 若输入来自 `JSON.parse` 且无验证直接拼入 SQL，升级为 CRITICAL

#### 类别 6: 其他常见问题 (MEDIUM)

| 检查项 | 特征 |
|--------|------|
| 硬编码端口/主机 | `http://localhost:`, `http://127.0.0.1:` 在生产代码中 |
| 调试标志遗留 | `DEBUG=true`, `NODE_ENV=development` 硬编码 |
| 不安全的随机数 | `Math.random()` 用于安全上下文（token 生成、密码重置） |
| HTTPS 缺失 | `http://` 在生产 API 调用中（非 localhost） |
| 错误详情暴露 | `reply.send(err)` 或 `res.status(500).json(err)` 可能泄露堆栈 |
| `.env` 文件被提交 | `git diff --cached --name-only` 含 `.env`（非 `.env.example`）→ 升级为 CRITICAL |
| 硬编码密钥文件路径 | `readFileSync('...key...')` 或 `readFileSync('...pem...')` 中路径为字符串常量 |
| SDK debug 模式开启 | `debug: true` 或 `debug: 'true'` 在生产配置中 |

### 3. 输出报告

按以下格式输出：

```
## 安全扫描报告

**扫描范围：** N 个文件
**扫描时间：** <timestamp>

### CRITICAL (N 项) — 必须修复后才能继续

| 文件:行 | 类别 | 问题 |
|----------|------|------|
| src/foo.ts:12 | 硬编码凭证 | AWS Access Key 硬编码 `AKIA...` |

### HIGH (N 项) — 强烈建议修复

| 文件:行 | 类别 | 问题 |
|----------|------|------|
| src/bar.ts:8 | 敏感日志 | 密码出现在 `console.log` 中 |

### MEDIUM (N 项) — 建议修复

| 文件:行 | 类别 | 问题 |
|----------|------|------|

### 通过项

- 已检查 N 个文件，M 个文件无问题
- 已检查的类别：硬编码凭证 / 敏感日志 / 未认证路由 / 环境变量泄露 / SQL注入 / 其他

### 操作建议

- 存在 CRITICAL 项 → **阻断**，修复后重新扫描
- 仅有 HIGH 及以下 → 通过，但建议修复 HIGH 项后归档
- 全部通过 → 安全扫描通过 ✓
```

### 4. 阻断规则

| 扫描结果 | 行为 |
|----------|------|
| 存在 CRITICAL | 阻断 `/openspec-apply-change` 继续，要求修复后重新扫描 |
| 存在 HIGH（无 CRITICAL） | 允许继续，但在 `/openspec-archive-change` 前再次提醒 |
| 仅 MEDIUM | 允许继续，在报告中列出 |
| 全部通过 | 静默通过 |

## 集成方式

在 `/openspec-apply-change` 的 `verification-before-completion` 步骤后，加入安全扫描：

```
每个任务完成 → pnpm build + pnpm test + pnpm lint → 安全扫描 → 下一任务
```

在 `/openspec-archive-change` 的步骤 2（检查 artifact 完成度）后，加入最终安全扫描：

```
openspec status → 安全扫描 → 检查 task 完成度 → ...
```

## 领域特化规则（本项目的额外检查）

针对 edgeloop 项目的特有模式：

- **Scanner 配置**：`src/apps/scanner/server/` 下的配置文件搜索 `password`、`secret`、`key` 字段
- **数据源插件**：`src/market-interface/plugins/*/` 下检查 `fetch` 调用是否使用 HTTPS
- **WebSocket 连接**：检查 `ws://` 是否应替换为 `wss://`
- **交易所凭证**：`ALPACA_`、`OKX_` 前缀的环境变量不应出现在前端或日志中
- **Proto 文件**：`.proto` 中不应包含 `secret`、`password` 等敏感字段名
- **密钥文件路径**：检查 `readFileSync`/`readFile` 调用，若路径中包含 `key`、`pem`、`secret` 且路径为字符串常量（非 `path.join` 动态拼接），标记为 HIGH
- **`.env` 文件提交**：检查 `git diff --cached --name-only` 中是否包含 `.env` 文件（非 `.env.example`），若有 → CRITICAL

## Gotchas

扫描时容易忽略的问题，遇到以下信号应停下来复查：

| 信号 | 应该检查什么 |
|------|-------------|
| 文件中有 `process.env` 但没有看到 `.env.example` | 检查是否有 `.env` 文件被意外提交 |
| 环境变量读取后跟 `\|\|` 一个带凭据的默认连接串（如 `postgres://user:pass@host`） | 硬编码凭据回退：配置缺失时静默连默认实例，源码内明文密码 — 改为 `if (!url) throw`（from lesson-052） |
| 看到 `JSON.parse` 后直接拼 SQL | 升级为 CRITICAL（输入无验证 + 注入双重风险） |
| 看到 `try { ... } catch(err) { reply.send(err) }` | 检查是否暴露了内部堆栈信息 |
| 看到 `setTimeout` / `setInterval` 中有 `fetch` | 检查是否缺少错误处理，可能静默吞异常 |
| 文件名为 `*.test.ts` 或 `*.spec.ts` | 测试夹具中硬编码的测试凭证是正常的 — 但确认不是真实凭证 |
| 看到 `TODO` 或 `FIXME` 旁有凭证相关代码 | 标记为 HIGH，提示开发者清理 |

## 常见漏报与对策

| 漏报场景 | 根因 | 对策 |
|----------|------|------|
| 凭证从 JSON/YAML 配置文件加载 | 扫描器只检查 `.ts`/`.tsx` 文件 | 扩展扫描到 `.json`/`.yaml`（排除 `package.json`/`tsconfig.json`） |
| 通过 Base64 编码隐藏凭证 | 肉眼不可读 | 检查长 Base64 字符串（>40 字符）且变量名含 `key`/`secret`/`token` |
| 环境变量在 CI/CD 配置中写死 | 非源代码文件 | 建议 `.github/workflows/` 中的 secret 使用 `${{ secrets.XXX }}` 而非明文 |
| 第三方 SDK 的 debug 模式开启 | `debug: true` 可能输出请求体和响应 | 搜索 `debug:\s*true` 在生产配置文件中 |
| 硬编码的加密密钥/IV | 非 `key` 变量名但用于加密 | 搜索 `createCipheriv`、`createHmac` 调用中的硬编码参数 |
