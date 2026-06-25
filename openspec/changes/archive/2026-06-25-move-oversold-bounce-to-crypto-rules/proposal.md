## Why

`oversold-bounce`（超卖反弹）是 Rule 接口的「规则模版」——组合 RSI 和 MACD 两个指标，仅当两者同时满足条件才输出信号。它是加密市场场景的典型规则，而非所有市场的通用基础设施。按照上轮变更确立的架构原则（各 app 的 `server/rules/` 存放市场专属规则），将其从 strategy-runner 的 `builtin/` 迁移到 crypto-server 的 `src/rules/`，作为 app 层自定义规则的第一个实际示例。

## What Changes

- **新增** `src/apps/crypto/server/src/rules/oversold-bounce.ts` — 从 strategy-runner builtin 移植，`import type { Rule }` 改用 `@hon/edgeloop/strategy-runner/dist/lib`
- **修改** `src/strategy-signal/strategy-runner/src/rules/index.ts` — 从 `registerBuiltinRules()` 中移除 `oversoldBounceRule` 注册
- **修改** `src/strategy-signal/strategy-runner/src/rules/builtin/oversold-bounce.ts` — 删除原文件
- **修改** `src/apps/crypto/server/src/index.ts` — 在 `main()` 中注册 `oversold-bounce` 规则
- **更新** Strategy Runner README — 从「内置规则」表中移除 `oversold-bounce`

## Capabilities

### New Capabilities

*（无新增 capability——这是现有功能的目录迁移）*

### Modified Capabilities

- `strategy-signal--strategy-runner`: `registerBuiltinRules()` 不再注册 `oversold-bounce`，该规则改由 `@hon/edgeloop/crypto-server` 的 `main()` 注册
- `apps--crypto--server`: `main()` 新增 `oversold-bounce` 规则注册

## Impact

- **受影响包**: `@hon/edgeloop/strategy-runner`（移除 builtin 注册）、`@hon/edgeloop/crypto-server`（新增注册）
- **功能影响**: 策略运行器自带的 7 条内置规则变为 6 条基础规则 + 1 条在 crypto-server 中注册的规则模版。对于仅使用 `registerBuiltinRules()` 而不使用 crypto-server 的消费者，`oversold-bounce` 将不再自动注册。
- **向后兼容**: **BREAKING** — 如果存在直接 import `oversoldBounceRule` 并自行注册的代码，不受影响；如果依赖 `registerBuiltinRules()` 自动包含该规则，需改为同时调用 crypto-server 的 `main()` 或直接 import `oversoldBounceRule` 后手动 `registerRule()`。
