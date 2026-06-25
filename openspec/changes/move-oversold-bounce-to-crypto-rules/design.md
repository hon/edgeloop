## Context

`oversold-bounce` 是 7 条内置规则中唯一的 `type: 'template'` 规则（其他 6 条均为 `basic`）。它属于「组合规则」——在 `evaluate()` 内部通过 `ctx.compute()` 调用 RSI 和 MACD 两个指标，组合判断后输出信号。这是典型的加密市场分析模式，应归属于 crypto 应用层。

上一轮变更 `add-strategy-runner-lib-entry` 已建立 infrastructure：
- `@hon/edgeloop/strategy-runner/dist/lib` 提供 `registerRule`、`registerBuiltinIndicators`、`registerBuiltinRules` 等注册函数
- `src/apps/crypto/server/` 已具备 `src/rules/` 目录和 `main()` 入口，可直接添加自定义规则注册

本次变更利用这套 infrastructure 完成 `oversold-bounce` 的迁移。

## Goals / Non-Goals

**Goals:**
- 将 `oversold-bounce` 从 strategy-runner builtin 移到 crypto-server rules
- import 路径从相对路径 (`../types`) 改为 library 路径 (`@hon/edgeloop/strategy-runner/dist/lib`)
- crypto-server 的 `main()` 在注册内置基础规则后注册 `oversold-bounce`
- 更新 strategy-runner README 反映规则归属变化

**Non-Goals:**
- 不修改 `oversold-bounce` 的评估逻辑和接口
- 不修改其他 6 条 builtin 规则
- 不修改 strategy-runner 的 Fastify 服务行为（`api/one-shot` 和 `api/rules` 仍可正常使用——规则注册不依赖文件位置，`registerRule()` 后即可被 `getRule()` 查询）

## Decisions

### 决策 1：注册时机

| 方案 | 评估 |
|------|------|
| **方案 A（选）**：crypto-server `main()` 中注册 | ✅ 利用已有入口，`main()` 调用 `registerBuiltinRules()` 后再注册 `oversoldBounceRule` |
| 方案 B：单独注册函数 | ❌ 过度设计，一条规则不需要独立函数 |

**选择方案 A**：在 `main()` 中 `import` 并 `registerRule(oversoldBounceRule)`。

### 决策 2：import 路径

```typescript
// 新路径（library entry）
import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/dist/lib'
import { registerRule } from '@hon/edgeloop/strategy-runner/dist/lib'
```

与原文件唯一的区别：`import type { Rule } from '../types'` → `import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/dist/lib'`。`RuleContext` 在原文件中通过 `ctx` 参数隐式使用，显式 import 更清晰。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 仅使用 `registerBuiltinRules()` 的消费者（如 scanner 直接调用 runner one-shot）将失去 `oversold-bounce` | scanner 当前通过 HTTP 调用 runner，规则注册在 runner 进程中完成——而 runner 进程由 strategy-runner 的 `main()` 启动，调用的是 `registerBuiltinRules()`。如果 runner 进程不加载 crypto-server，`oversold-bounce` 将不可用。| **解决**：strategy-runner 的 `main()` 原本就是注册全部 7 条规则。本次迁移后，runner 的 `main()` 注册 6 条基础规则 + `oversold-bounce` 不再内置。**如果 runner 服务需要该规则，应在 runner 启动流程中 import crypto-server 或手动注册。** |
| 向后兼容 | 标记为 BREAKING change，在 proposal 中说明 |
