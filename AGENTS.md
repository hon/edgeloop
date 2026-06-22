# edgeloop

**语言: AI 输出默认使用中文，除非用户明确要求英文。**
**包括通过 superpowers 等 skill 生成的所有文档、代码注释、对话内容等。skill 模板中的英文占位文本翻译为中文后再输出。**

## 跨会话记忆（claude-mem）

### 会话启动时
每次新会话开始时，使用 `claude_mem_search` 搜索与本项目相关的历史记忆：
1. 搜索 `"edgeloop"` 获取最近的会话摘要
2. 搜索 `"project status"` 或 `"design decision"` 获取项目状态和架构决策
3. 搜索 `"change"` 或 `"propose"` 获取最近的变更记录
4. **读取 `knowledge/lessons/lesson-index.md` 获取经验索引，了解项目积累的工程经验**
5. **加载 `knowledge/INDEX.md`** 获取全域领域上下文——5 个业务域的核心 Specs、数据流、代码入口、已知陷阱。后续所有 Bug 排查和功能开发均以此索引为语义入口
6. 将关键信息纳入当前上下文，避免重复决策

### 会话中自动检索
当用户提到以下话题时，应主动搜索 claude-mem：
- 提及"之前说过/讨论过/做过" — 搜索相关关键词
- 提及具体功能名、包名、变更名 — 搜索该名称
- 项目进度或状态查询 — 搜索最近的变更和决策

## 工作流规则

所有对项目代码的变更（新增、修改、删除功能/模块/文件）必须通过 OpenSpec 工作流：

1. **创建变更记录** — 使用 `/opsx-propose` 创建 change，包含 proposal、design、specs
2. **实施** — 使用 `/opsx-apply` 在隔离环境实现
3. **审查归档** — 通过代码审查后归档变更

> **例外**：仅修改配置值（如 `.env`、`sync.config.json`）或文档的描述性调整不在此限。
> 业务逻辑常量（如 `MAX_RETRIES = 10`）的修改仍属代码变更，需走完整流程。

## 技术栈
- 运行环境: Node.js
- 包管理: pnpm (workspaces)
- 语言: TypeScript
- 数据流: RxJS
- 后端框架: Fastify
- 前端框架: React

## 工作空间目录
- `src/apps/` — 面向用户的应用 (如 `dashboard/`)
- `src/ai-orchestrator/` — 编排层
- `src/strategy-signal/` — 策略与信号层 (strategy-runner, rules)
- `src/trading-engine/` — 核心交易引擎
- `src/market-interface/` — 市场接口层 (data, plugins, ws-subscription)
- `src/data-storage/` — 数据存储层 (sync-engine, local-db)
- `src/shared/` — 跨层共享 (core-types, telemetry, proto)

## 约定规范

### 数据格式规范
- 所有时间戳为 Unix 毫秒 (`number`)
- 交易对格式: `EXCHANGE:BASE/QUOTE` (如 `ALPACA:BTC/USD`)
- K线周期格式: Branded string 类型
  - 日线以下（秒/分/时）用小写: `'30s'`, `'5m'`, `'1h'`
  - 日线以上（含）（日/周/月）用大写: `'1D'`, `'1W'`, `'1M'`

### 目录与命名规范
- 数据源插件包命名规则: `market-data-{source}-plugin`，如 `@hon/edgeloop/market-data-tickflow-plugin`，目录 `src/market-interface/plugins/tickflow/`
- **app 内部目录命名：** 后端用 `server/`，前端用 `web/`。如 `src/apps/scanner/server/` + `src/apps/dashboard/web/`

### Spec 命名规约
`openspec/specs/` 下的 spec 名称使用 `{module}--{submodule}--{name}` 前缀规约与 `src/` 模块层级对齐：
- `market-interface--{name}` — 对应 `src/market-interface/`
- `apps--scanner--{name}` — 对应 `src/apps/scanner/`
- `strategy-signal--strategy-runner--{name}` — 对应 `src/strategy-signal/strategy-runner/`
- `data-storage--sync-engine--{name}` — 对应 `src/data-storage/sync-engine/`
- `apps--dashboard--{name}` — 对应 `src/apps/dashboard/`
- `shared--{name}` — 对应 `src/shared/`
- 跨模块/全局性 spec 不使用前缀（如 `architecture-overview.md`）
- 分隔符 `--`（双横线），最多 3 段

### 文档规范
- **所有导出的类型、接口、函数、类及其 public 方法必须写 TSDoc 注释**，格式与项目中现有注释保持一致（`@param name - 描述`、`@returns`、`@throws`、`@example`、`@see {@link}`）
- **每个核心功能包目录必须有 `README.md`**（占位目录除外），内容包含：
  - 一句话描述（这个包是做什么的）
  - 快速开始示例（几行代码的用法演示）
  - API 概览（导出的主要类/函数/接口）
  - 关联文档链接（对应的 `openspec/specs/` 设计规范）
  - README 不重复 spec 中的设计决策和接口契约，只聚焦"怎么用"

## 工作流
- `openspec/specs/` — 设计规范
- `.opencode/` — OpenSpec 技能和命令
