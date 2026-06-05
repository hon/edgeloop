# trading-agents

**语言: AI 输出默认使用中文，除非用户明确要求英文。**

## 技术栈
- 运行环境: Node.js
- 包管理: pnpm (workspaces)
- 语言: TypeScript
- 数据流: RxJS
- 后端框架: Fastify
- 前端框架: React

## 工作空间目录
- `apps/` — 可运行应用 (server, dashboard)
- `packages/` — 共享库 (core-types, market-data, agents, broker, risk)

## 约定规范
- 所有时间戳为 Unix 毫秒 (`number`)
- 交易对格式: `EXCHANGE:BASE/QUOTE` (如 `ALPACA:BTC/USD`)
- K线周期格式: Branded string 类型 — `'1m'`, `'5m'`, `'1h'`, `'1d'`

## 常用命令
- `pnpm dev` — 启动开发
- `pnpm build` — 构建所有包
- `pnpm test` — 运行测试
- `pnpm lint` — 代码检查
