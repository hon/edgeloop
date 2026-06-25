## ADDED Requirements

### Requirement: Crypto Server 包结构与 Workspace 注册

crypto 应用 SHALL 拥有独立的 server 端包 `@hon/edgeloop/crypto-server`，目录位于 `src/apps/crypto/server/`，与现有的 `src/apps/crypto/web/`（`@hon/edgeloop/crypto-ui`）平行。该包 SHALL 在 `pnpm-workspace.yaml` 中注册为 workspace 成员。

#### Scenario: Workspace 包可被 pnpm 识别

- **WHEN** 执行 `pnpm list --filter @hon/edgeloop/crypto-server`
- **THEN** pnpm SHALL 返回该包的信息（名称、版本、路径）

#### Scenario: 包结构完整

- **WHEN** 检查 `src/apps/crypto/server/` 目录
- **THEN** SHALL 存在以下文件：`package.json`、`tsup.config.ts`、`tsconfig.json`、`vitest.config.ts`
- **AND** SHALL 存在以下子目录：`src/`、`src/rules/`、`src/strategies/`
- **AND** SHALL 存在 `README.md` 说明包用途和快速开始

### Requirement: Crypto Server 依赖 Strategy Runner Library

`@hon/edgeloop/crypto-server` SHALL 声明对 `@hon/edgeloop/strategy-runner` 的 workspace 依赖，并通过 `./lib` 子路径导入类型和注册函数。

#### Scenario: 依赖声明正确

- **WHEN** 检查 `src/apps/crypto/server/package.json` 的 `dependencies`
- **THEN** SHALL 包含 `"@hon/edgeloop/strategy-runner": "workspace:*"`
- **AND** 构建时 pnpm SHALL 正确解析该依赖

#### Scenario: TypeScript 编译通过

- **WHEN** 在 `src/apps/crypto/server/src/` 中编写 `import type { Rule } from '@hon/edgeloop/strategy-runner/lib'`
- **AND** 执行 `pnpm --filter @hon/edgeloop/crypto-server typecheck`
- **THEN** TypeScript SHALL 编译通过，无类型错误

### Requirement: Crypto Server 入口文件结构

`src/apps/crypto/server/src/index.ts` SHALL 作为包的主入口，包含最小可行的启动流程：

1. 从 `@hon/edgeloop/strategy-runner/lib` 导入 `registerRule`、`registerIndicator` 及相关类型
2. 调用 `registerBuiltinIndicators()` 和 `registerBuiltinRules()` 确保基础能力就绪
3. 加载 `./rules/` 和 `./strategies/` 中的自定义实现（初始为空目录）
4. 导出 `main()` 函数供外部调用

#### Scenario: 入口文件可执行

- **WHEN** 编译并执行 `node dist/index.cjs`
- **THEN** 进程 SHALL 完成注册流程并正常退出（或持续运行，取决于设计选择）
- **AND** 不抛出导入错误

### Requirement: 规则与策略目录就位

`src/apps/crypto/server/src/rules/` 和 `src/apps/crypto/server/src/strategies/` SHALL 作为空目录存在，各含一个 `.gitkeep` 文件确保目录被 git 跟踪。目录中的 `README.md` 说明该目录用途和如何添加自定义实现。

#### Scenario: 目录结构可被 git 跟踪

- **WHEN** 执行 `git status`
- **THEN** `src/apps/crypto/server/src/rules/.gitkeep` SHALL 出现在未跟踪或已暂存文件列表中
- **AND** `src/apps/crypto/server/src/strategies/.gitkeep` SHALL 同理

#### Scenario: README 指导开发者

- **WHEN** 阅读 `src/apps/crypto/server/src/rules/README.md`
- **THEN** SHALL 包含示例代码展示如何实现 `Rule` 接口
- **AND** SHALL 说明通过 `../index.ts` 中的 `registerRule()` 注册

### Requirement: tsup 构建配置

`@hon/edgeloop/crypto-server` SHALL 使用 tsup 构建，入口为 `src/index.ts`，输出 CJS 和 ESM 双格式到 `dist/` 目录。

#### Scenario: 构建成功

- **WHEN** 执行 `pnpm --filter @hon/edgeloop/crypto-server build`
- **THEN** tsup SHALL 生成 `dist/index.cjs` 和 `dist/index.js`
- **AND** 构建日志 SHALL 无错误

### Requirement: 设计文档更新

`docs/superpowers/specs/2026-06-21-strategy-runner-design.md` SHALL 更新以下内容以对齐当前代码实现：

- §2.1 目录结构：移除 `apps/strategies/` 和 `apps/rules/` 全局目录，新增 `apps/crypto/server/strategies/` 和 `apps/crypto/server/rules/` 的说明
- §2.2 分层职责表：更新 `apps/strategies/` 和 `apps/rules/` 的条目，反映按市场作用域存放的设计变更
- §2.5 规则插件示例代码：更新 import 路径为 `@hon/edgeloop/strategy-runner/lib`
- §3.2 策略独立性：将"apps/strategies/" 更新为"各 app 的 server/rules/ 和 server/strategies/"
- 新增修订记录条目标注本次更新

#### Scenario: 设计文档与代码一致

- **WHEN** 阅读设计文档中关于目录结构的描述
- **THEN** SHALL 与 `ls src/apps/crypto/server/src/rules/` 的实际目录一致
- **AND** 示例代码中的 import 路径 SHALL 与实际可用的包路径一致
