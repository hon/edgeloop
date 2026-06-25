## Why

Strategy Runner 的原始设计（`2026-06-21-strategy-runner-design.md` §2.1-§2.5）明确要求应用层能够通过 `import type { Rule, Strategy } from '@hon/edgeloop/strategy-runner'` 直接引入类型和注册函数，在 apps 层实现自定义规则/策略。但当前 `@hon/edgeloop/strategy-runner` 的 `package.json` exports 指向的是 `src/server/index.ts`（Fastify 服务二进制），不是 library API——导致其他包 import 时会意外启动一个 HTTP 服务器。需要补齐缺失的 library 入口点，并创建 crypto app 的 server 骨架结构（含 `rules/`、`strategies/` 子目录），使应用层可以代码级定义自定义规则和策略。

## What Changes

- **新增** `src/strategy-signal/strategy-runner/src/lib.ts` — library 入口，re-export 核心类型、接口和注册函数
- **修改** `src/strategy-signal/strategy-runner/tsup.config.ts` — 添加 `src/lib.ts` 为第二个构建入口
- **修改** `src/strategy-signal/strategy-runner/package.json` — 添加 `./lib` 子路径 exports
- **新增** `src/apps/crypto/server/` — crypto 应用专属后端骨架（package.json、tsup 构建配置、vitest 测试配置）
- **新增** `src/apps/crypto/server/src/index.ts` — 启动入口（导入 Runner，注册自定义规则/策略）
- **新增** `src/apps/crypto/server/src/rules/` 空目录 — 自定义规则实现位置
- **新增** `src/apps/crypto/server/src/strategies/` 空目录 — 自定义策略实现位置
- **修改** `pnpm-workspace.yaml` — 注册 `src/apps/crypto/server` 为 workspace 包
- **更新** `docs/superpowers/specs/2026-06-21-strategy-runner-design.md` — 对齐当前代码实现（目录层级、app scoped 策略/规则）

## Capabilities

### New Capabilities

- `strategy-signal--strategy-runner--lib-entry`: Strategy Runner 的 library 入口点，使应用层可通过 `@hon/edgeloop/strategy-runner/lib` 导入纯类型和注册函数（不含服务端启动逻辑）
- `apps--crypto--server`: crypto 应用专属后端服务骨架，提供 `rules/` 和 `strategies/` 目录用于实现该市场的自定义规则和策略

### Modified Capabilities

*（无现有 spec 需求变更——本变更仅补齐缺失的实现组件，不修改已有 spec 行为）*

## Impact

- **受影响包**: `@hon/edgeloop/strategy-runner`（仅新增 lib 入口，不影响 server 入口）
- **新增包**: `@hon/edgeloop/crypto-server`
- **受影响文件**: `pnpm-workspace.yaml`（添加 workspace 注册）
- **文档**: `docs/superpowers/specs/2026-06-21-strategy-runner-design.md`（更新目录层级说明）
