## Why

Edgeloop 已具备扫描发现市场信号的能力（Scanner），但缺乏"策略管理"这一中间层——用户创建策略、配置参数、追踪策略状态的完整链路。当前 `strategies` 表已存在于 PG 中，但没有对应的 API 和 UI 来管理策略数据。

新增策略管理功能，让用户能创建、查看、编辑策略，为后续"策略 → 信号 → 执行"的完整交易链路补上关键一环。

## What Changes

- **新建 `src/services/strategies/`** — 策略 CRUD 后端服务，独立 Fastify 进程（`:3003`），读写 PG `strategies` 表
- **Crypto 前端新增 3 个页面** — 策略列表页（`/strategies`）、新增策略页（`/strategies/create`）、编辑策略页（`/strategies/:id/edit`）
- **侧边导航栏增加"策略管理"** — 放在"首页"和"扫描器"之间，含子菜单
- **Vite proxy 加路由规则** — `/api/strategies/*` → `:3003`，前端零改动

## Capabilities

### New Capabilities
- `services--strategies--crud`: 策略 CRUD 后端服务，提供 RESTful API 对 PG `strategies` 表进行增删改查操作
- `apps--crypto--strategy-management`: Crypto 前端策略管理页面，包含列表、新增、编辑三个视图

### Modified Capabilities

*无 — 当前不修改已有的 spec 行为。*

## Impact

| 模块 | 变更类型 | 说明 |
|------|---------|------|
| `src/services/strategies/` | 🆕 新建包 | 新服务目录：`package.json`、`tsconfig.json`、`tsup.config.ts`、`server/` |
| `src/apps/crypto/web/src/pages/` | 🆕 新增 | 3 个策略管理页面组件 |
| `src/apps/crypto/web/src/components/Sidebar.tsx` | ✏️ 修改 | 新增"策略管理"导航项 |
| `src/apps/crypto/web/src/RoutesConfig.tsx` | ✏️ 修改 | 添加 `/strategies/*` 路由 |
| `src/apps/crypto/web/vite.config.ts` | ✏️ 修改 | 新增 `/api/strategies` proxy 规则 |
| `openspec/specs/services--strategies--crud/` | 🆕 新增 | 策略 CRUD 规范 |
| `openspec/specs/apps--crypto--strategy-management/` | 🆕 新增 | 策略管理 UI 规范 |
