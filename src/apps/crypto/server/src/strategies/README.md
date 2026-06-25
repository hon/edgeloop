# Crypto 自定义策略

在此目录下编写实现 `Strategy` 接口的 TypeScript 文件，定义加密货币市场专用的 Continuous 模式策略。

## 示例

```ts
// my-strategy.ts
import type { Strategy, StrategyEvent, StrategyContext, Instruction } from '@hon/edgeloop/strategy-runner/dist/lib'

export const myStrategy: Strategy = {
  id: 'my-strategy',
  name: '我的策略',
  description: '策略描述',
  requiredSymbols: 'single',
  subscriptions: [{ type: 'candle', historyDepth: 50 }],

  onEvent(event: StrategyEvent, ctx: StrategyContext): void | Instruction | Instruction[] {
    // 在此实现策略逻辑
    // 返回 Instruction 表示建议交易，返回 undefined 表示无动作
    return undefined
  },
}
```

然后在 `../index.ts` 中通过 RunnerService 注册策略。

> **注意**：策略注册需要 `RunnerService` 实例，该实例由 Strategy Runner 服务进程管理。
> crypto-server 可通过调用 Runner 的 Continuous 模式 HTTP API（`POST /api/strategies`）注册策略，
> 或直接导入 `RunnerService` 并在同一进程中管理（需要 `PgDataStore` 连接）。
