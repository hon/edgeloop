---
topic: "postgres-js-mock-in-vitest"
gotcha: "postgres.js 的 `sql(rows, ...cols)` 函数式调用与 `sql\`...\`` 模板标签共存；vitest mock 必须区分两种形态，且结果对象绝不能是可 thenable 的（会被 await 永久挂起）。"
related_skills: []
domain: "data-pipeline"
lesson_number: 37
created: 2026-07-16
updated: 2026-07-16
---

# vitest 中 mock postgres.js 双形态调用 + thenable 挂起陷阱

## 上下文

为 `ArchiveService.syncFills()` 写单元测试时，需要 mock `Writer.getSql()` 返回的 postgres.js `Sql` 实例。
源码同时使用两种 postgres.js 调用形态：

1. 函数式调用：`this.sql(batch, ...FILLS_COLUMNS)` — 把行数组作为第一个参数，列名作为后续参数
2. 模板标签调用：`this.sql\`INSERT INTO trade_fills ${片段} ON CONFLICT ...\``

真正写入 trade_fills 时，源码是 `this.sql\`INSERT ... ${this.sql(batch, ...cols)}\`` —— 即函数式调用的返回值作为模板标签的插值。

## 问题/现象

两个独立坑，叠加导致测试跑不通：

### 坑 1：thenable 挂起（await 永久 pending）

最初用 `Object.assign(result, { then })` 想让 `await` 后能读到 `result.count`，结果 `await this.sql(...)` 永远不返回（测试超时）。
**根因**：postgres.js 的查询结果是 thenable 的（实现了 `.then`）。一旦 mock 返回的数组也被挂上 `.then`，`await` 把它当成 Promise 反复 `.then` 链，落入无限等待。

### 坑 2：函数式调用的行数组位置

修复挂起后改 `return Promise.resolve(result)`（result 是纯数组，count 挂在数组上），但又报 `TypeError: rows is not iterable`。
**根因**：在 mock 的 `tag(strings, ...values)` 里，`strings` 是模板字符串数组、`values` 才是插值。`INSERT` 分支原代码取 `values[0]` 当行数组 —— 这只在**模板标签**调用成立。但源码真正触发 INSERT 的是 `this.sql\`INSERT ... ${this.sql(batch, ...cols)}\``，其中 `this.sql(batch, ...cols)` 是**函数式调用**，行数组 `batch` 在函数式调用里是 `strings` 参数本身，不是 `values[0]`。

两种形态下行数组的位置不同：
- 函数式调用 `sql(rows, ...cols)` → 行数组是 `strings`（第一个参数，且 `strings[0]` 是对象）
- 模板标签 `sql\`... ${rows}\`` → 行数组是 `values[0]`

## 根因

postgres.js 的 `sql` 既是模板标签函数又是普通函数（函数式批量插入是 postgres.js 的一等特性）。mock 若不分形态处理，要么拿不到行数组，要么误把函数式调用的 `strings`（此时是行对象数组）当成 SQL 片段。

额外陷阱：mock 返回对象若带 `.then` 会被 `await` 当成 Promise 链，导致永久挂起（这是 postgres.js 真实行为——结果可 `await` 也可直接读 `count`）。

## 方案

### mock 结构（经实测可用）

```ts
// 模板标签：处理真实 SQL（SELECT / INSERT 模板标签形态）
const tag = (strings: TemplateStringsArray, ...values: unknown[]) => {
  const sql = strings.join('?').replace(/\s+/g, ' ').trim()
  // INSERT trade_fills：行数组在函数式调用时经 sqlProxy 透传为 values[0]
  if (sql.includes('INSERT INTO trade_fills')) {
    const rows = values[0] as Array<Record<string, unknown>>
    // ...幂等统计
  }
  const result: unknown[] = []
  // count 直接挂在纯数组上（不要挂 .then）
  ;(result as unknown as { count: number }).count = inserted
  return Promise.resolve(result) // result 是纯数组 → await 安全
}

// 函数式调用 sql(rows, ...cols)：直接把行数组透传出去
// 这样外层 INSERT 模板的 values[0] 就是原始行数组
const sqlProxy = Object.assign(
  (strings: TemplateStringsArray, ...values: unknown[]) => {
    if (Array.isArray(strings) && typeof strings[0] === 'object') {
      return strings // 函数式调用：返回行数组，供外层模板标签作为 values[0]
    }
    return tag(strings, ...values) // 模板标签
  },
  { json: (v: unknown) => v }, // sql.json(v) 原样返回
)
```

### 关键纪律

1. **结果对象绝不挂 `.then`** —— count 直接挂在纯数组上，`await Promise.resolve(result)` 即可读到 `result.count`。
2. **函数式调用 `sql(rows,...cols)` 的行数组是 `strings`**，不是 `values[0]`；靠 `typeof strings[0] === 'object'` 区分两种形态。
3. `sql.json(v)` 必须作为 `sqlProxy` 的方法存在（源码 `this.sql.json({...})`），否则 `this.sql.json is not a function`。

## 关联

- lesson-026：postgres.js `sql(values, ...cols)` 的参数上限（65534）——同一语法的生产侧陷阱
- lesson-022：postgres.js BIGINT 返回 string 的拼接陷阱
