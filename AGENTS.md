# trading-agents

**语言: AI 输出默认使用中文，除非用户明确要求英文。**
**包括通过 superpowers 等 skill 生成的所有文档、代码注释、对话内容等。skill 模板中的英文占位文本翻译为中文后再输出。**

## 项目状态
纯设计阶段，无代码脚手架。所有包结构和技术栈是已定的设计决策，尚未初始化。
设计文档位于 `openspec/specs/`。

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
- 数据源插件包命名规则: `market-data-{source}-plugin`，如 `@hon/trading-agents/market-data-tickflow-plugin`，目录 `packages/market-data-tickflow-plugin/`
- **所有导出的类型、接口、函数、类及其 public 方法必须写 TSDoc 注释**，格式与项目中现有注释保持一致（`@param name - 描述`、`@returns`、`@throws`、`@example`、`@see {@link}`）
- **app 内部目录命名：** 后端用 `server/`，前端用 `web/`。如 `apps/scanner/server/` + `apps/scanner/web/`

## 工作流
- `openspec/specs/` — 设计规范
- `.opencode/` — OpenSpec 技能和命令
