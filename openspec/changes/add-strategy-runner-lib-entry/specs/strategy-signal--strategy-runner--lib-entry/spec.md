## ADDED Requirements

### Requirement: Library 入口导出核心类型

`@hon/edgeloop/strategy-runner/lib` SHALL 导出以下纯类型，使应用层可 `import type` 后实现自定义规则/策略：

- `Strategy` — 策略接口
- `StrategyEvent`, `StrategyContext`, `StrategyOutput`, `StrategyStatus` — 策略相关类型
- `Rule`, `RuleContext` — 规则接口及上下文
- `Indicator` — 指标接口
- `IndicatorResult`, `RuleJudgement` — 计算结果类型
- `SignalAssessment`, `Instruction`, `DiagnosticEntry`, `OutputMetadata` — 输出结构类型
- `EventSubscription`, `StrategyEventType`, `CandleEvent`, `TimerEvent` — 事件系统类型
- `OneShotRequest`, `OneShotResult`, `OneShotMatchedSymbol` — 一次性扫描类型

#### Scenario: 应用层导入 Rule 类型

- **WHEN** 开发者在 `src/apps/crypto/server/src/rules/` 中编写 `import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/lib'`
- **THEN** TypeScript 编译器 SHALL 正确解析 `Rule` 和 `RuleContext` 类型
- **AND** 导入不触发任何服务端启动逻辑

#### Scenario: 构建产物生成正确的类型声明

- **WHEN** 执行 `pnpm --filter @hon/edgeloop/strategy-runner build`
- **THEN** `dist/lib.d.ts` SHALL 包含所有导出类型的声明
- **AND** `dist/lib.d.mts`（ESM 类型）SHALL 存在且与 CJS 类型一致

### Requirement: Library 入口导出注册函数

`@hon/edgeloop/strategy-runner/lib` SHALL 导出以下运行时函数和注册表，使应用层可在进程启动时注册自定义规则/指标：

- `registerRule(rule: Rule): void` — 注册自定义规则
- `getRule(id: string): Rule` — 按 ID 获取规则
- `ruleRegistry: Map<string, Rule>` — 规则注册表
- `registerIndicator(indicator: Indicator): void` — 注册自定义指标
- `getIndicator(id: string): Indicator` — 按 ID 获取指标
- `indicatorRegistry: Map<string, Indicator>` — 指标注册表
- `createRuleContext(): RuleContext` — 创建规则上下文

#### Scenario: 注册自定义规则

- **WHEN** 应用层调用 `registerRule({ id: 'my-rule', name: 'My Rule', description: '...', evaluate: (candles, params, ctx) => ({ ... }) })`
- **AND** 该规则的 `id` 未与已有规则冲突
- **THEN** 规则 SHALL 成功注册到 `ruleRegistry`
- **WHEN** 随后调用 `getRule('my-rule')`
- **THEN** SHALL 返回该规则实例

#### Scenario: 重复注册检测

- **WHEN** 应用层调用 `registerRule()` 时 `id` 已存在于 `ruleRegistry`
- **THEN** SHALL 抛出 `Error` 包含 `"already registered"` 消息

### Requirement: Library 入口不含服务端启动逻辑

`@hon/edgeloop/strategy-runner/lib` SHALL NOT 导出或隐式执行以下内容：
- `main()` 函数
- `RunnerService` 类
- `runOneShot()` 函数
- `dotenv` 配置加载
- `PgDataStore` 实例化
- Fastify `app.listen()` 调用
- 任何其他需数据库连接或网络端口的逻辑

#### Scenario: Library import 无副作用

- **WHEN** 在其他 Node.js 进程中执行 `import { registerRule } from '@hon/edgeloop/strategy-runner/lib'`
- **THEN** 进程 SHALL NOT 启动 HTTP 服务器
- **AND** 进程 SHALL NOT 尝试连接 PostgreSQL

### Requirement: 与 Server 入口的隔离

主入口 `@hon/edgeloop/strategy-runner`（`.exports["."]`）SHALL 保持现有行为不变——作为 Fastify 服务启动。Library 入口 `@hon/edgeloop/strategy-runner/lib`（`.exports["./lib"]`）SHALL 独立运作，二者不互相干扰。

#### Scenario: 服务启动不受 Library 入口影响

- **WHEN** 执行 `node dist/index.cjs` 启动 Strategy Runner 服务
- **THEN** Runner SHALL 正常注册内置规则和指标
- **AND** SHALL 启动 Fastify 服务监听配置的端口
- **AND** 构建产物中 `dist/lib.*` 文件的存在不影响服务启动
