# Crypto 自定义规则

在此目录下编写实现 `Rule` 接口的 TypeScript 文件，定义加密货币市场专用的扫描规则。

## 示例

```ts
// my-custom-rule.ts
import type { Rule, RuleContext, RuleJudgement } from '@hon/edgeloop/strategy-runner/dist/lib'
import type { Candle } from '@hon/edgeloop-types'

export const myCustomRule: Rule = {
  id: 'my-custom-rule',
  name: '我的自定义规则',
  description: '自定义规则的简要说明',

  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): RuleJudgement | null {
    // 在此实现判断逻辑
    // 返回 RuleJudgement 表示匹配，返回 null 表示不匹配
    return null
  },
}
```

然后在 `../index.ts` 中通过 `registerRule()` 注册：

```ts
import { registerRule } from '@hon/edgeloop/strategy-runner/dist/lib'
import { myCustomRule } from './rules/my-custom-rule'

registerRule(myCustomRule)
```
