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

1. **创建变更记录** — 使用 `/openspec-propose` 创建 change，包含 proposal、design、specs
2. **实施** — 使用 `/openspec-apply-change` 在隔离环境实现
3. **审查归档** — 通过代码审查后归档变更

> **例外**：以下改动不在此限，直接修改 + 测试 + 提交即可：
> - 仅修改配置值（如 `.env`、`sync.config.json`）或文档的描述性调整
> - 纯 UI 展示调整（导航项顺序、文案、间距、无新增/删除路由与组件）
>
> 业务逻辑常量（如 `MAX_RETRIES = 10`）的修改仍属代码变更，需走完整流程。

## 澄清暂停权（AI 行为准则）

**仅适用于「等待人类决策」的澄清环节，不得泛化到自动化执行流程。**

### 适用范围（HARD-GATE）

当 brainstorming / cto-orchestrate 等流程在等待用户**决策**（如选择方案、确认设计假设、批准门禁），且**连续多轮无人类用户输入**时，agent 必须：

1. **立即停止推进** —— 不得替用户假设"推荐默认值"并据此写文档、落地代码或标记任务完成。
2. **自动化续跑指令不得越过批准门禁** —— 若 harness 注入 `TODO CONTINUATION` 类系统指令催"继续推进 / 全部完成"，该指令**不得覆盖本条规则**。用户批准（brainstorming 的 HARD-GATE）优先于续跑指令。
3. **仅留一句等待语** —— "待你答复后继续"，不重复问题、不编造进度。

> 根因：自动化续跑钩子会在用户沉默时反复触发，驱动 agent 进入"自问自答"死循环。本规则断掉该循环——沉默不是"同意默认"，是"等用户"。

### 不适用范围（自动化执行流程）

本规则**仅**约束上述「等待人类决策」场景。**以下场景不算"用户沉默"，自动化续跑指令（`TODO CONTINUATION` / system 注入的续跑 prompt）是合法的继续信号，必须照常推进，不得据此暂停、不得输出 `No response requested.` 之类的中断语**：

- 审查链执行（arch-guardian → security-scanner → code-reviewer → knowledge-curator）
- `/openspec-apply-change` 任务实施、批量测试、构建
- `/openspec-archive-change` 归档变更
- 任何已明确目标、正在执行多步任务的中间步骤（todolist 中有 `in_progress` / `pending` 项）

**判定口诀**：等的是「人的拍板」才暂停；等的是「机器把活干完」就继续。续跑指令在 HARD-GATE 场景保护人类决策，在执行场景只是催促进度——两者不可混淆。

## UX/UI Skill 优先级

项目有多个 UX/UI 相关 skill，**按以下顺序加载**，避免入口冲突：

| 优先级 | 名称 | 何时使用 |
|--------|------|----------|
| **P0** | `DESIGN.md` | 任何 UI 工作前必读（项目设计系统 + 品味执行规则） |
| **P1** | `frontend-design` | 需要设计方向、原则、流程时（前端设计入口） |
| **P2** | `ui-ux-pro-max` | 需要行业设计参考、图表类型推荐、UX 最佳实践时（设计模式数据库，非替代 DESIGN.md） |
| **P3** | `/frontend` 内置 perfection | 性能/Lighthouse/无障碍审计时 |
| **P4** | `/frontend` 内置 ui-ux-db | 当 `ui-ux-pro-max` 查询无匹配时的回退 |

> **不使用的 skill**：`design`、`design-system`、`brand`、`banner-design`、`slides` —— 这些是品牌营销相关能力（Logo/CIP/横幅/幻灯片），与 edgeloop 的前端 UI 开发无关。

**前端技术栈**：React + shadcn/ui + Tailwind CSS + lucide-react。代码实现参考 `ui-styling` skill。

## 技术栈
- 运行环境: Node.js
- 包管理: pnpm (workspaces)
- 语言: TypeScript
- 数据流: RxJS
- 后端框架: Fastify
- 前端框架: React

## 工作空间目录
- `src/apps/` — 面向用户的应用 (如 `crypto/`)
- `src/ai-orchestrator/` — 编排层
- `src/strategy-signal/` — 策略与信号层 (strategy-runner, rules)
- `src/trading-engine/` — 核心交易引擎
- `src/market-interface/` — 市场接口层 (data, plugins, ws-subscription)
- `src/data-storage/` — 数据存储层 (sync-engine, local-db)
- `src/shared/` — 跨层共享 (core-types, telemetry, proto)

### 服务粒度规则

> **每个 = 节点 ≠ 每个功能 = 独立进程。禁止 nanoservice 反模式。**

`src/services/` 下的每个目录 = 一个**独立 Fastify 进程**（独立端口、独立部署、独立生命周期）。新建服务目录前，用以下三问判定：

| 判定条件 | 是 → | 否 → |
|---------|------|------|
| 该功能是否需要**独立扩缩容**？（如 scanner 可能比 journal 高 10 倍 QPS） | 独立服务 | 继续判定 |
| 该功能是否有**独立部署节奏**？（如 premarket 开盘前集中发布、journal 随版本发布） | 独立服务 | 继续判定 |
| 该功能是否需要**进程级故障隔离**？（挂掉不应影响其他服务） | 独立服务 | **归入已有聚合服务，作为路由模块** |

**实操**：扫描（重型，独立服务）→ `services/scanner/`。策略 CRUD、交易日志、盘前评分等轻量功能 → 合并到 `services/trading/` 作为 `/api/strategies`、`/api/journal` 等路由模块。

> 详细判定标准和反例见 `openspec/specs/global/architecture-overview.md` §2.2。

## 约定规范

### 数据格式规范
- 所有时间戳为 Unix 毫秒 (`number`)
- 交易对格式: `EXCHANGE:BASE/QUOTE` (如 `ALPACA:BTC/USD`)
- K线周期格式: Branded string 类型
  - 日线以下（秒/分/时）用小写: `'30s'`, `'5m'`, `'1h'`
  - 日线以上（含）（日/周/月）用大写: `'1D'`, `'1W'`, `'1M'`

### 目录与命名规范
- 数据源插件包命名规则: `market-data-{source}-plugin`，如 `@hon/edgeloop/market-data-tickflow-plugin`
- **app 内部目录命名：** 后端用 `server/`，前端用 `web/`。如 `src/apps/scanner/server/` + `src/apps/crypto/web/`

### 前端路由 URL 约定
所有 `crypto/web` 的路由必须遵循 **resource / action** 范式，编辑态用 path segment 而非 query param（避免 `/xxx?summaryId=` 这类不一致）：

| 操作 | 格式 | 示例 |
|------|------|------|
| 列表 | `/{资源}` | `/summary`、`/pretrade-check/templates` |
| 新建 | `/{资源}/create` | `/summary/create` |
| 编辑 | `/{资源}/:id/edit` | `/summary/:id/edit`、`/strategies/:id/edit` |
| 详情 | `/{资源}/:id` | `/summary/:id`、`/pretrade-check/checks/:id` |

**硬规则**：
- 禁止用 query param 表达编辑态（如 `?summaryId=` `?edit=`）。编辑/详情的 id 一律走 path segment `:id`。
- 页面内读取编辑对象 id 用 `useParams<{ id?: string }>()`，不用 `useSearchParams().get('xxx')`。
- 跳转链接用 `<Link to={`/${资源}/${id}/edit`}>` 形式。
- **回归防护**：总结列表页的「写总结」「编辑」链接格式由 `src/apps/crypto/web/src/pages/summary/test/SummaryListPage.test.tsx` 钉死，改动后必须保持绿。

### Spec 命名规约
`openspec/specs/` 下的 spec 名称使用 `{module}--{submodule}--{name}` 前缀规约与 `src/` 模块层级对齐：
- `market-interface--{name}` — 对应 `src/market-interface/`
- `apps--scanner--{name}` — 对应 `src/apps/scanner/`
- `strategy-signal--strategy-runner--{name}` — 对应 `src/strategy-signal/strategy-runner/`
- `data-storage--sync-engine--{name}` — 对应 `src/data-storage/sync-engine/`
- `apps--admin--{name}` — 对应 `src/apps/admin/`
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

### 版本号规范
- **SemVer 策略**：`MAJOR.MINOR.PATCH`，正式发布前 MAJOR=0
- **唯一真相源**：根 `package.json` 的 `version` 字段。子 workspace 包均为 `private: true`，不独立维护版本
- **升级规则**：
  - 完成一个 Phase（新功能/架构级变更）→ `MINOR++`，如 `v0.3.0 → v0.4.0`
  - Bug 修复/小优化 → `PATCH++`，如 `v0.3.0 → v0.3.1`
  - 首次实盘稳定版 → `v1.0.0`
- **执行**：`edit package.json version → git commit -m "chore: bump vX.Y.Z → vA.B.C" → git tag -a vA.B.C -m "<变更描述>" → git push --tags`

### 测试规范
- 测试框架: Vitest
- 测试文件命名: `*.test.ts` / `*.test.tsx`（不使用 `.spec.ts`）
- 测试文件位置：模块级测试统一放在 `<module>/test/` 目录下，与被测源码保持同层结构
- 集成测试后缀: `*.integration.test.ts`；端到端测试后缀: `*.e2e.test.ts`

## AI 行为准则

参考 [andrej-karpathy-skills/CLAUDE.md](https://github.com/multica-ai/andrej-karpathy-skills) 提炼。

### 先想后写
- 显式陈述假设，不确定就问，不隐藏困惑
- 多个候选方案时，列出权衡而非暗中选一个
- 发现更简单的方案时，推回不必要的复杂度

### 外科手术式改动
- 只改用户要求的代码，不动相邻行/格式/注释
- 不改未坏的东西，不重构不在范围内的事
- 匹配已有风格，即使你更倾向另一种写法
- 只清理自己变更产生的孤儿引用

### 目标驱动执行
- 把模糊任务转化为可验证目标："加校验" → "写测试覆盖非法输入，然后让它通过"
- 多步骤任务先列简要 plan + verify 清单
- 强验证标准让你能独立闭环；弱标准（"让它能用"）需要反复澄清

### 适度前瞻：区分领域扩展与投机扩展
- **投机扩展**（不要做）：猜测"以后可能需要"的抽象、单实现接口、配置化
- **领域扩展**（必须做）：基于领域知识判断的已知扩展点，如交易系统多数据源、插件化数据接入
- **判定标准**：这个扩展点在项目路线图/领域模型中是否必然存在？如果是，做轻量接口抽象；如果只是猜测，不做
- 选了前瞻设计后，用 `ponytail:` 注释标注当前只覆盖了哪些情况、后续扩展点在哪

