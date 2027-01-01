---
name: test-quality
description: Use when test files exist and need quality evaluation beyond pass/fail — checking boundary condition coverage, flaky test risks, mock quality, assertion strength, and RxJS subscription hygiene. Use after /openspec-apply-change task completion or periodically on the full test suite.
category: code-quality-review
status: active
created: 2026-06-11
updated: 2026-06-18
---

# 测试质量守护者

## 概述

对测试文件执行系统性质量评估，不只问"测试过没过"，而是问"测试有多好"。核心原则：**边界覆盖 = 健壮性、无 flaky = 可靠性、好 mock = 可维护性、强断言 = 有效性**。

## 触发时机

- `/openspec-apply-change` 全部任务完成后（在 code-reviewer 之后运行）
- 定期：每 5 个归档变更后跑一次全量测试质量扫描
- 手动：用户说"评估测试质量"或"检查测试覆盖"时

## 评估流程

### 1. 确定评估范围

```bash
# 如果是变更审查场景
git diff --name-only main...HEAD -- "*.test.ts" "*.spec.ts" "*.test.tsx" "*.spec.tsx"

# 如果是定期全量扫描
find src -name "*.test.ts" -o -name "*.spec.ts" -o -name "*.test.tsx"
```

### 2. 逐维度评估（5 个维度）

对每个测试文件，按以下维度逐项检查：

#### 维度 1: 边界条件覆盖

检查被测函数的参数是否有对应的边界测试：

| 检查项 | 判断方式 | 级别 |
|--------|---------|------|
| 被测函数可抛出异常但无 `toThrow` 测试 | 读源码找到 `throw`，查测试文件是否有 `expect().toThrow()` | Important |
| 数值参数未测 0 | 被测函数接受 number 参数，测试无 0 用例 | Important |
| 数值参数未测负数 | 同上 | Important |
| 数组/集合参数未测空数组 | 被测函数接受数组，测试无 `[]` 用例 | Important |
| 字符串参数未测空串 | 被测函数接受 string，测试无 `""` 用例 | Important |
| 极大值/极小值未测 | 金融计算应测 `Number.MAX_SAFE_INTEGER` 或领域极值 | Minor |
| 可选参数未测 undefined | 被测函数有可选参数，测试全传了实参 | Minor |

**规则**：
- 如果被测函数只有 happy path（无 throw/无边界约定），不强制要求边界测试
- 如果被测函数是纯工具函数（如 `add(a,b)`），数学边界必须覆盖
- **等价边界不重复标记**：若源码中的条件是 `x <= 0`，测试已覆盖 `x = 0`，则 `x = -1` 的缺失不算 Important（两者触发同一分支）。此时降级为 Minor 或直接不告警
- 如果同一个 throw 语句对应多个合法边界方向（如 `x <= 0 || x > 100`），两个方向都必须有独立测试

#### 维度 2: Flaky 风险

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| 全局可变状态无 beforeEach 重置 | `let globalXxx` 在 `describe` 外，且无对应的 `beforeEach(() => { globalXxx = ... })` | Important |
| `setTimeout`/`setInterval` 无 await | `setTimeout` 后紧跟断言，无 `vi.runAllTimers()` 或 `await` | Important |
| `vi.useFakeTimers()` 无恢复 | 有 `useFakeTimers` 但无 `useRealTimers` 或 `afterEach` 恢复 | Important |
| `vi.mock` 全局但无清理 | 顶层 `vi.mock('xxx')` 无 `vi.unmock` | Important |
| 测试间共享可变对象引用 | 多个 it 使用同一个 `const data = { ... }` 且测试中修改 | Minor |
| 依赖外部环境变量 | `process.env.XXX` 在测试中读取但未 mock | Minor |
| `Math.random()` 在测试断言中 | 断言依赖 `Math.random()` 返回值 — 非确定性 | Minor |

**规则**：
- 如果 `beforeEach` 中有重置逻辑 → 不告警
- 如果使用 `vi.hoisted` 正确管理 mock → 不告警
- `setTimeout` + `vi.useFakeTimers() + vi.runAllTimers()` 组合 → 不告警

#### 维度 3: Mock 质量

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| Mock 无 afterEach 清理 | `vi.fn()`/`vi.spyOn`/`vi.mock` 出现，但 describe 块无 `afterEach(vi.restoreAllMocks)` | Important |
| Mock 了实现细节 | spyOn 了私有方法、spyOn 了内部依赖的实现函数 | Minor |
| 覆盖 `global.fetch` 无恢复 | `global.fetch = vi.fn()` 无保存恢复 | Important |
| 过度 mock — 被测函数也 mock 了 | mock 了被测模块自身的方法 | Important |
| mock 返回值不 realistic | `mockReturnValue(null)` 当实际 API 不可能返回 null | Minor |

**规则**：
- 如果使用 `vi.hoisted` 且 `beforeEach` 中有完整重置 → 不告警
- 测试文件使用 `vi.mock('fs')` 等自动 hoisted mock + `vi.clearAllMocks` 在 `afterEach` → 不告警

#### 维度 4: 断言质量

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| 测试无任何 `expect` | `it(` 块内无 `expect(` | Critical |
| 断言太弱 — toBeDefined/null/truthy | `expect(x).toBeDefined()` / `toBeTruthy()` / `not.toBeNull()` | Important |
| 只断言一个字段 | 被测函数返回对象，但只验证了 1 个字段 | Important |
| 用 `toEqual` 代替更精确的匹配器 | `toEqual({...})` 当 `toMatchObject({...})` 更合适 | Minor |
| 异步结果未用 `resolves`/`rejects` | `const r = await fn(); expect(r)` 而非 `expect(fn()).resolves` | Minor |
| `expect.hasAssertions()` 未使用 | 异步测试且有 `done()` 回调，但未声明断言数量 | Minor |

**规则**：
- 如果测试名包含 "should not throw" 且被测函数确实只会抛或不抛 → `toBeDefined` 可接受
- 如果是类型测试（验证编译期行为），弱断言可接受 → Minor

#### 维度 5: RxJS 测试规范

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| `subscribe()` 无 `unsubscribe()` 或 `takeUntil` | `subscribe(` 无对应 `unsubscribe` 且不在 `afterEach` 中 | Important |
| Subject 从不 `complete()` | `new Subject()` 出现，但无 `.complete()` 调用 | Important |
| `done()` 可能永不调用 | `done()` 在条件分支内（if/else），非所有路径可达 | Important |
| `interval`/`timer` 无 `take` 限制 | `interval(N).subscribe(` 无 `.pipe(take(` | Important |
| 用 `as any` 访问 Subject 内部 | `(subject as any).source` 等 | Minor |
| 未使用 `firstValueFrom`/`lastValueFrom` | 手动 subscribe + done 模式，当可用 `firstValueFrom` 时 | Minor |

### 3. 评分

每个文件按维度评分：

| 等级 | 条件 |
|------|------|
| **A** | 0 Important + 0 Critical + ≤3 Minor |
| **B** | 0 Important + ≤5 Minor |
| **C** | 1-3 Important |
| **D** | 4-6 Important 或 ≥1 RxJS Important |
| **F** | ≥7 Important 或 ≥1 Critical |

### 4. 输出报告

```
## 测试质量评估报告

**评估范围：** N 个测试文件
**评估时间：** <timestamp>

---

### 评分总览

| 文件 | 边界 | Flaky | Mock | 断言 | RxJS | 评分 |
|------|------|-------|------|------|------|------|
| src/foo.test.ts | ✅ | ⚠️ 1I | ✅ | 🔴 2I | ✅ | C |

### Critical（N 项）— 测试无效或从不失败

| 文件:行 | 维度 | 问题 |
|----------|------|------|

### Important（N 项）— 显著降低测试可靠性

| 文件:行 | 维度 | 问题 | 建议 |
|----------|------|------|------|

### Minor（N 项）— 改进建议

| 文件:行 | 维度 | 问题 | 建议 |
|----------|------|------|------|

### 高优先级改进项（评分 D 或 F 的文件）

| 文件 | 评分 | 首要问题 |
|------|------|---------|

### 整体评估

- A 级文件: N 个 (X%)
- B 级文件: N 个 (X%)
- C 级文件: N 个 (X%)
- D 级文件: N 个 (X%)
- F 级文件: N 个 (X%)
- 平均评分: B

### 趋势（如有历史数据）

← 如果有上次评估数据，对比变化
```

### 5. 阻断规则

| 评估结果 | 行为 |
|----------|------|
| 存在 F 级文件 | **阻断** — 测试无效，必须重写 |
| 存在 D 级文件 ≥ 3 | **阻断** — 测试质量过低 |
| 存在 D 级文件 < 3 | 建议修复后归档，在报告中列出 |
| 仅 C 级及以下 | 允许，在报告中列出 |
| 全部 A/B | 静默通过 |

## 集成方式

在 `/openspec-apply-change` 的 code-reviewer 之后插入：

```
全部任务完成 → security-scanner → code-reviewer → test-quality → 合并到 main
```

全量扫描命令（定期运行）：
```bash
# 扫描全部测试文件
find src -name "*.test.ts" -o -name "*.spec.ts" | xargs <test-quality-eval>
```

## Gotchas

| 信号 | 应该检查什么 |
|------|-------------|
| 新增了 async 函数但测试无 `rejects` | 检查异步错误路径有没有测 |
| 测试文件很短（<20 行） | 检查是否只测了 happy path |
| `it.todo` 或 `it.skip` 存在 | 标记为 Minor — 提示补充 |
| 测试文件中 `any` 很多 | 检查 mock 类型是否不完整 |
| `beforeAll` 而不是 `beforeEach` | 检查状态是否在测试间泄漏 |
| 测试名是 "should work" / "should not fail" | 标记为 Minor — 名称应描述行为 |
| mock 通过但未验证真实环境 | 外部 API 集成必须有真实冒烟测试，mock 通过不代表真实环境能跑通（from lesson-004） |
| React 测试中使用 `setTimeout` 等 macrotask | React 19 中 `act()` 不自动 flush setTimeout，需显式 `vi.advanceTimers`（from lesson-005） |
| 使用 TimescaleDB Hypertable 的测试 | Hypertable 写入绕过事务回滚，传统 BEGIN/ROLLBACK 无效，必须独立测试数据库 + DROP DATABASE（from lesson-016） |
| 组件用 `import.meta.env.DEV` 做分支（dev 预填凭据 / 调试开关） | 只测 dev 分支不够：补 `vi.stubEnv('DEV', false)` 用例断言生产分支不预填、不渲染提示，`afterEach` 调 `vi.unstubAllEnvs()`；build 后 grep `dist/` 确认凭据字面量未进生产包（from lesson-053） |

## 常见误报与对策

| 误报场景 | 根因 | 对策 |
|----------|------|------|
| 把等价边界标记为缺失 | 源码 `x <= 0` 已测 `x = 0`，skill 又报缺少负数测试 | 遵循"等价边界不重复标记"规则：同一条件分支只要求一个测试 |
| 把 mock 框架自带的清理误判为缺失 | `vi.mock` 是 hoisted 且自动恢复的 | 检查是否有 `vi.hoisted` 或 vitest 自动清理机制 |
| 把 Happy Path Only 的纯工具函数标记为边界缺失 | 工具函数如 `add(a,b)` 确实需要边界测试 | 检查函数复杂度：简单算术可以放宽，涉及金融计算必须严格 |
| tests 被标记为 D 但整体代码质量高 | 评分过于严格 | 看上下文：新项目初始阶段可以宽松，成熟项目必须严格 |

### 从经验沉淀中提取的 Gotchas

- mock 测试通过 ≠ 真实环境能跑通，外部 API 集成必须有真实冒烟测试（from lesson-004）
- React 19 中 act() 不自动 flush setTimeout，macrotask 状态需显式等待（from lesson-005）
- TimescaleDB Hypertable 写入绕过标准 PG 事务语义，传统 BEGIN/ROLLBACK 测试隔离无效，必须用独立测试数据库 + DROP DATABASE 策略（from lesson-016）

