## Why

项目目前没有统一的端口规划，7 个 Fastify 服务的默认端口分散在各自 `server/index.ts` 中，存在两个具体问题：

1. **`a-shares-server` 与 `trading` 服务默认端口冲突** — 两者默认值都是 3003，同时启动必冲突
2. **`scanner` 和 `ai-orchestrator` 都使用通用环境变量名 `PORT`** — 同一个变量名两个不同默认值（3000 vs 4000），若在 `.env` 中设置 `PORT=3000` 会导致 orchestrator 意外绑定到 3000

这两个问题导致开发环境中频繁发生端口冲突，服务启动失败。

## What Changes

- **修复冲突**：`a-shares-server` 默认端口从 3003 改为 3004
- **消除同名变量歧义**：`scanner` 从 `PORT` 改为 `SCANNER_PORT`，`ai-orchestrator` 从 `PORT` 改为 `ORCHESTRATOR_PORT`
- **建立端口分配表**：在 `design.md` 中明确记录所有已分配端口

## Capabilities

### New Capabilities

无新能力引入。本次仅修复端口冲突和 env var 命名问题。

### Modified Capabilities

无 spec 级行为变更。纯默认值修改和环境变量重命名。

## Impact

| 文件 | 变更 |
|------|------|
| `src/services/scanner/server/index.ts` | `process.env.PORT` → `process.env.SCANNER_PORT`，默认值 3000 不变 |
| `src/ai-orchestrator/server/src/index.ts` | `process.env.PORT` → `process.env.ORCHESTRATOR_PORT`，默认值 4000 不变 |
| `src/apps/a-shares/server/src/index.ts` | 默认端口 3003 → 3004 |
| `src/ai-orchestrator/server/src/clients/scanner-client.ts` | `SCANNER_URL` 默认值 `http://localhost:3000` — 无需变更（scanner 默认端口 3000 不变） |

**向后兼容**：若用户已通过环境变量显式指定端口（如 `A_SHARES_SERVER_PORT=3003`），不受影响。
