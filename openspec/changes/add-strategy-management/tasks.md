## 1. 策略后端服务 — 项目脚手架

- [x] 1.1 创建 `src/services/strategies/` 目录结构（`package.json`、`tsconfig.json`、`tsup.config.ts`、`server/`）
- [x] 1.2 添加 `@hon/edgeloop/service-strategies` 到 `pnpm-workspace.yaml`
- [x] 1.3 创建 `server/index.ts` — Fastify 启动入口（`:3003`，health check、CORS）

## 2. 策略后端服务 — CRUD 路由

- [x] 2.1 实现 `GET /api/strategies` — 查询全部策略（SELECT * FROM strategies ORDER BY created_at DESC）
- [x] 2.2 实现 `POST /api/strategies` — 创建策略（INSERT，market_type 自动填充 'crypto'）
- [x] 2.3 实现 `GET /api/strategies/:id` — 查询单个策略
- [x] 2.4 实现 `PUT /api/strategies/:id` — 更新策略
- [x] 2.5 添加参数校验（name 必填、status 枚举校验）

## 3. 前端 — Vite proxy & 导航

- [x] 3.1 修改 `vite.config.ts` 添加 `/api/strategies` → `:3003` proxy 规则
- [x] 3.2 修改 `Sidebar.tsx` 新增"策略管理"导航项（含子菜单：添加策略、编辑策略）
- [x] 3.3 修改 `RoutesConfig.tsx` 添加策略管理相关路由

## 4. 前端 — 策略管理页面

- [x] 4.1 创建 `pages/strategies/StrategyListPage.tsx` — 策略表格列表（调用 GET /api/strategies）
- [x] 4.2 创建 `pages/strategies/StrategyCreatePage.tsx` — 新增策略表单（调用 POST /api/strategies）
- [x] 4.3 创建 `pages/strategies/StrategyEditPage.tsx` — 编辑策略表单（调用 GET + PUT /api/strategies/:id）

## 5. 测试

- [x] 5.1 添加后端服务测试（策略 API CRUD 基础路径）
- [x] 5.2 添加前端页面测试（列表渲染、表单提交）

## 6. 验证

- [x] 6.1 `pnpm install` 确保依赖安装正确
- [x] 6.2 编译验证：`pnpm --filter @hon/edgeloop/service-strategies build`
- [x] 6.3 前端编译验证：`pnpm --filter @hon/edgeloop/crypto-ui build`
