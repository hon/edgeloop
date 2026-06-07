## Context

Scanner 是一个基于 Fastify 的后端服务（`apps/scanner/`），提供 `POST /scan` API 执行指定标的的规则扫描。已有 7 条内置规则和完整的数据源插件体系（TickFlow/A 股、OKX/永续合约）。DataSourcePlugin 接口已提供 `availableSymbols()` 方法可获取全市场标的列表。

当前缺失 Web 界面，用户只能通过 curl 或 Postman 调用 API。

## Goals / Non-Goals

**Goals:**
- 提供一个 React Web 界面，用户可在浏览器中完成"选市场 → 选规则 → 扫描 → 看结果"的全流程
- 新增 `POST /api/scan-all` 端点，利用 `availableSymbols()` 实现全市场扫描
- 新增 `GET /api/rules` 端点，前端动态获取规则列表，保持前后端一致
- 开发体验流畅：Vite HMR + API 代理

**Non-Goals:**
- 不引入状态管理库、UI 组件库等额外依赖（保持轻量）
- 不支持标的输入/筛选、时间范围自定义、规则参数自定义（后续迭代）
- 不改变现有 `POST /scan` API 的行为

## Decisions

| 决策 | 选择 | 备选方案 | 理由 |
|------|------|----------|------|
| 前端部署方式 | Fastify `@fastify/static` 托管 | 独立部署、反向代理 | 单服务部署，无需额外运维；开发时 Vite 代理 API |
| 前端项目位置 | `apps/scanner/ui/` | `apps/dashboard/` | 用户选择方案 B，与后端同仓库；后续可独立为 dashboard |
| 规则元数据传递 | `GET /api/rules` 后端接口 | 前端硬编码 | 新增规则无需修改前端，自动同步 |
| 默认时间范围 | `from = 90 天前` | 7 天、30 天 | 覆盖 RSI(14)、MACD(26) 等规则最小数据需求 |
| CSS 方案 | 普通 CSS（不使用 CSS Modules） | CSS Modules、Tailwind | 组件少，单页面，CSS 文件本身就在组件层级中隔离 |
| 状态管理 | React `useState` | Zustand、Redux | 页面状态简单（4 个状态），无需外部库 |
| 规则参数传递 | 前端传 `params: {}`，规则文件内写死默认值 | 前端配置参数 UI | MVP 阶段无需参数配置，降低复杂度 |

## Risks / Trade-offs

- **[性能]** 全市场扫描（A 股约 5000 只）当前使用串行遍历，可能较慢 (~1-2 分钟) → MVP 接受，后续可改并行或分批
- **[数据量]** 无数据源时 API 返回 503，前端需正确处理错误状态 → 已实现错误展示
- **[节点兼容]** `import.meta.dirname` 需 Node 21+，当前项目使用 Node 24 → 无兼容问题
