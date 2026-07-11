## Context

项目共有 7 个 Fastify 服务，各自在 `server/index.ts` 中通过 `process.env.<VAR> || <DEFAULT>` 声明端口。当前存在两个问题：

1. **端口冲突**：`a-shares-server` 和 `trading` 默认值都是 3003
2. **同名变量歧义**：`scanner` 和 `ai-orchestrator` 都使用 `process.env.PORT`，但含义不同

### 当前端口分配

| 服务 | 文件 | 环境变量 | 默认值 | 问题 |
|------|------|---------|--------|------|
| scanner | `services/scanner/server/index.ts` | `PORT` | 3000 | ⚠️ 通用名 |
| strategy-runner | `strategy-signal/strategy-runner/src/server/index.ts` | `STRATEGY_RUNNER_PORT` | 3001 | ✅ |
| crypto-server | `apps/crypto/server/src/index.ts` | `CRYPTO_SERVER_PORT` | 3002 | ✅ |
| trading | `services/trading/server/index.ts` | `TRADING_PORT` | 3003 | ✅ |
| a-shares-server | `apps/a-shares/server/src/index.ts` | `A_SHARES_SERVER_PORT` | 3003 | ⚠️ 与 trading 冲突 |
| live-trading | `services/live-trading/server/index.ts` | `LIVE_TRADING_PORT` | 3010 | ✅ |
| ai-orchestrator | `ai-orchestrator/server/src/index.ts` | `PORT` | 4000 | ⚠️ 通用名 |

## Goals / Non-Goals

**Goals:**
- 消除所有服务端口的默认值冲突
- 统一环境变量命名风格（`{SERVICE_NAME}_PORT`）
- 建立一份权威的端口分配表，记录在当前 `design.md` 中

**Non-Goals:**
- 不改变各服务的默认端口值（仅修复冲突的）
- 不涉及 Docker 端口映射变更（PostgreSQL 5433→5432 不受影响）
- 不创建中心化的端口配置注册表（过于重量级，保持了简化后的现状）

## Decisions

### D1. a-shares-server 默认端口：3003 → 3004

| 选项 | 理由 |
|------|------|
| **3004（选定）** | trading 已使用 3003，a-shares-server 是较轻量的规则菜单服务，3004 与 3002(crypto) 保持相近的编号区间 |
| 3005 | 也可以，但与 crypto(3002) 间距过大，无必要 |
| 3011 | 与 live-trading(3010) 相邻，但 a-shares 是 app 层服务，留在 300x 段更合理 |

### D2. scanner 环境变量：`PORT` → `SCANNER_PORT`

`PORT` 是通用环境变量名，多个服务共用同一名称导致：
- 在 `.env` 中设置 `PORT=3000` 后，orchestrator 读取到 `PORT` 会覆盖其 4000 的默认值
- 同一进程空间内无法区分两个服务的端口

改为 `SCANNER_PORT`，与其他服务（`TRADING_PORT`、`STRATEGY_RUNNER_PORT` 等）保持一致的 `{SERVICE_NAME}_PORT` 命名风格。

### D3. ai-orchestrator 环境变量：`PORT` → `ORCHESTRATOR_PORT`

理由与 D2 相同。没有选择 `AI_ORCHESTRATOR_PORT` 是因为 `ORCHESTRATOR_PORT` 更短且在项目上下文中足够清晰。

### D4. 不引入中心化端口注册

避免过度设计。当前 7 个服务各自声明默认端口的方式简单直接，配合统一的环境变量命名风格已能消除冲突。未来如果引入服务发现（Consul/K8s），端口规划自然由基础设施接管。

## 最终端口分配表（变更后）

| 服务 | 环境变量 | 默认值 |
|------|---------|--------|
| scanner | `SCANNER_PORT` | 3000 |
| strategy-runner | `STRATEGY_RUNNER_PORT` | 3001 |
| crypto-server | `CRYPTO_SERVER_PORT` | 3002 |
| trading | `TRADING_PORT` | 3003 |
| a-shares-server | `A_SHARES_SERVER_PORT` | 3004 |
| live-trading | `LIVE_TRADING_PORT` | 3010 |
| ai-orchestrator | `ORCHESTRATOR_PORT` | 4000 |

## Risks / Trade-offs

- **向后兼容风险**：如果用户已通过 `.env` 的 `PORT=3000` 来配置 scanner，改为 `SCANNER_PORT` 后需更新环境变量。可输出变更提醒。
- **a-shares 硬编码端口**：当前没有其他服务硬编码引用 a-shares-server 的端口，变更安全。
