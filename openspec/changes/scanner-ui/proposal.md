## Why

Scanner 当前只提供 REST API（`POST /scan`），缺乏 Web 界面，使用门槛高。Phase 2 需要为 scanner 添加 React UI，让用户通过浏览器选择市场、选择规则、触发全市场扫描并查看结果。

## What Changes

- 新增 `POST /api/scan-all` 端点：遍历数据源下全部标的执行扫描
- 新增 `GET /api/rules` 端点：返回已注册规则元数据列表（id, name, description）
- 新增 `apps/scanner/ui/` Vite + React 前端项目
- 前端组件：MarketSelector、RulePicker、ScanButton、ScanResult
- Fastify 通过 `@fastify/static` 托管前端静态文件

## Capabilities

### New Capabilities
- `scanner-ui`: React Web 界面，支持市场选择（A股/OKX）、规则单选、全市场扫描触发、结果展示

### Modified Capabilities

（无，现有 API 接口和行为不变）

## Impact

- `apps/scanner/` — 新增 2 个路由文件 + 前端 `ui/` 子项目 + `@fastify/static` 依赖
- 开发流程 — 新增 `cd apps/scanner/ui && pnpm dev` 启动前端开发服务器
- 本地开发 — Vite 代理 `/api/*` → Fastify（端口 3000）
