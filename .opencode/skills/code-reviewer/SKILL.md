---
name: code-reviewer
description: Use when code changes are ready for review after implementation — before merging to main or archiving a change. Use after security-scanner and arch-guardian have run. Use when TSDoc completeness, type safety, error handling, performance, and code style need systematic verification.
category: code-quality-review
status: active
created: 2026-06-11
updated: 2026-06-18
---

# 代码审查守门员

## 概述

对代码变更执行系统化的多维度审查，聚合 security-scanner 和 arch-guardian 的输出，加上 TSDoc、类型安全、错误处理、性能、代码风格的独立检查。核心原则：**每个维度有 checklist，每类问题有阻断规则**。

## 触发时机

- `/opsx-apply` 全部任务完成后，合并到 main 之前
- `/opsx-archive` 归档前强制运行
- 手动：用户说"代码审查"或"review"时

## 审查流程

### 1. 收集上下文

```bash
# 获取变更文件
git diff --name-only main...HEAD 2>/dev/null || git diff --name-only --cached

# 获取变更统计
git diff --stat main...HEAD 2>/dev/null || git diff --stat --cached
```

读取以下文件了解审查上下文：
- `AGENTS.md` — 项目约定规范（时间戳格式、交易对格式、命名规则等）
- 变更关联的 `openspec/changes/<name>/design.md`（如存在）
- 变更关联的 `openspec/changes/<name>/proposal.md`（如存在）

### 2. 聚合已有报告

在开始独立检查前，先查看是否已有安全扫描和架构扫描的输出：

- 如果本会话中 security-scanner 已运行，提取其报告中的 **CRITICAL 项**作为审查的 Critical 项
- 如果本会话中 arch-guardian 已运行，提取其报告中的 **ERROR 项**作为审查的 Critical/Important 项
- 如果尚未运行，不等待，直接进行独立检查（后续可手动补跑）

### 3. 逐维度检查（7 个维度）

对每个变更文件，按以下顺序逐维度检查：

#### 维度 1: 安全审查（聚合）

| 检查项 | 如何判断 | 级别 |
|--------|---------|------|
| security-scanner CRITICAL 项 | 从聚合报告中提取 | Critical |
| security-scanner HIGH 项 | 从聚合报告中提取 | Important |
| 新增的 fetch 调用是否用 HTTPS | 搜索 `fetch("http://` 或 `fetch('http://` | Important |

#### 维度 2: 架构边界（聚合）

| 检查项 | 如何判断 | 级别 |
|--------|---------|------|
| arch-guardian ERROR 项 | 从聚合报告中提取 | Critical |
| arch-guardian WARN 项 | 从聚合报告中提取 | Important |
| 新增文件是否放在正确层级目录 | 对照 AGENTS.md 的 workspace 目录约定 | Important |

#### 维度 3: TSDoc 文档完整性

按 AGENTS.md 规范：**所有导出的类型、接口、函数、类及其 public 方法必须有 TSDoc 注释**。

对每个变更文件：
- 找到所有 `export` 声明（`export function`、`export class`、`export interface`、`export type`、`export const`）
- 检查其上方是否有 `/** ... */` 格式的 TSDoc 注释
- 对于函数/方法，检查 TSDoc 是否包含必要的标签：

| 符号类型 | 必需标签 |
|----------|---------|
| 函数（有参数） | `@param name - 描述` |
| 函数（有返回值，非 void） | `@returns` |
| 函数（可能抛出异常） | `@throws` |
| 类 | 类的 TSDoc + 所有 public 方法的 TSDoc |
| 接口/类型 | 接口的 TSDoc + 每个属性的 TSDoc（单行 `/** 描述 */` 可接受） |

**规则**：
- 缺少完整 TSDoc（无任何 `/** */` 注释）→ Important
- 有 TSDoc 但缺少必需的 `@param` 或 `@returns` 标签 → Important（与缺 TSDoc 同等对待）
- TSDoc 存在但格式不对（如用 `//` 注释代替 `/** */`）→ Minor
- `@param` 名称与实际参数不一致 → Important
- `@param` 存在但缺少 ` - 描述`（只有名称无说明）→ Minor
- private 方法/函数无 TSDoc → 不告警（仅 public 导出符号需要）

**常见漏报**：不要因为一个函数"已经有 TSDoc 块"就跳过。必须验证块内是否包含所有必需的 `@param` 和 `@returns` 标签。

#### 维度 4: 类型安全

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| `any` 类型 | `: any` 或 `<any>` 或 `as any` | Important |
| 不安全的类型断言 | `as ` 后跟具体类型（忽略 `as const`）且无运行时验证 | Important |
| 非空断言 `!` | `!` 出现在属性访问前（非逻辑非） | Important |
| `unknown` 未做类型守卫 | 直接 `as` 断言 `unknown` 类型 | Important |
| `@ts-ignore` 或 `@ts-expect-error` | 搜索这两个注释 | Minor（需人工确认必要性） |

**规则**：
- `as any` 在测试文件（`*.test.ts`、`*.spec.ts`）中 → 降级为 Minor
- 如果 `as` 前面有类型守卫（`if (typeof x === 'string')`），忽略
- 空对象类型 `{}` 或 `Record<string, any>` → Minor

#### 维度 5: 错误处理

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| 空 catch 块 | `catch` 后紧跟 `{ }` 或只有注释 | Important |
| 错误吞没（无 rethrow 无日志） | `catch (e) { return null }` 等静默吞没 | Important |
| try-catch 中 catch 后不处理 | `catch { }` (无参数) | Important |
| Promise 未 catch | `.then(...)` 无 `.catch(...)` | Important |
| throw 非 Error 对象 | `throw "string"` 或 `throw 123` | Minor |
| async 函数中未 try-catch 但有 await | 复杂的 await 链无错误处理 | Minor |

**规则**：
- 如果 catch 中有明确的降级逻辑（如返回默认值 + 日志），视为合理 → 不告警
- 如果 catch 中有 `throw` 或 `reject` → 视为错误传播，不告警
- 顶层 async 函数的未处理 await → 降级为 Minor（可能由调用方处理）

#### 维度 6: 性能

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| 同步文件 I/O | `readFileSync`、`writeFileSync`、`existsSync` 等 | Important |
| RxJS 订阅未管理 | `subscribe(` 后无对应的 `unsubscribe` 或 `takeUntil` | Important |
| 循环内创建大对象 | `for.*new ` 或 `.map` 中非必要的对象创建 | Minor |
| 不必要的深拷贝 | `JSON.parse(JSON.stringify(` | Minor |
| `console.log` 在循环/热路径 | 循环内的 `console.log` | Minor |

**规则**：
- 同步 I/O 在初始化/配置加载代码中 → 降级为 Minor
- 同步 I/O 在请求处理/扫描引擎/WebSocket 消息处理中 → Important
- `subscribe` 如果赋值给变量且有对应的 `unsubscribe` 调用 → 不告警

#### 维度 7: 代码风格与项目约定

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| 魔法数字 | `= [0-9]{3,}` 非 0/1/2 且无明显上下文 | Minor |
| 导出常量命名 | `export const` + camelCase（应 UPPER_SNAKE_CASE） | Minor |
| 函数圈复杂度过高 | 嵌套 if >3 层 或 switch >5 分支 或函数 >50 行 | Minor |
| 未使用变量 | `unusedVar` 或 TypeScript 编译会警告的 | Minor |
| 交易对格式 | 硬编码字符串如 `"BTC/USD"` 应为 `"EXCHANGE:BTC/USD"` | Important |
| 时间戳格式 | 使用 `Date.now() / 1000`（秒）而非 `Date.now()`（毫秒） | Important |
| K 线周期格式 | 裸 `string` 而非 branded type `KlineInterval` | Minor |

### 4. 输出报告

```
## 代码审查报告

**变更范围：** N 个文件（+X −Y 行）
**审查时间：** <timestamp>
**关联变更：** <change-name>（如有）

---

### Critical（N 项）— 必须修复后才能合并

| 文件:行 | 维度 | 问题 | 建议 |
|----------|------|------|------|

### Important（N 项）— 强烈建议修复

| 文件:行 | 维度 | 问题 | 建议 |
|----------|------|------|------|

### Minor（N 项）— 建议修复

| 文件:行 | 维度 | 问题 | 建议 |
|----------|------|------|------|

### 审查总结

- TSDoc 覆盖：X/Y 个导出符号有完整 TSDoc
- 类型安全：N 个 any/as/! 使用
- 错误处理：N 个问题
- 性能：N 个问题
- 风格：N 个问题

### 聚合状态

- 安全扫描：已聚合 / 未运行
- 架构扫描：已聚合 / 未运行

### 合并建议

- 存在 Critical → 🔴 阻断合并
- 仅 Important + Minor → 🟡 可以合并，建议修复 Important 项
- 仅 Minor → 🟢 可以合并
- 全部通过 → 🟢 审查通过
```

### 5. 阻断规则

| 审查结果 | 行为 |
|----------|------|
| 存在 Critical 项 | **阻断合并**，必须修复后重新审查 |
| 存在 Important 项 ≥ 5 | **建议不合并**，列出待修复项后询问用户 |
| 存在 Important 项 < 5 | 允许合并，在报告中列出 |
| 仅 Minor 项 | 允许合并，在报告中列出 |
| 全部通过 | 静默通过 |

## 集成方式

在 `/opsx-apply` 的步骤 8（全部任务完成后）中插入：

```
全部任务完成 → pnpm build + pnpm test + pnpm lint → security-scanner → code-reviewer → 合并到 main
```

在 `/opsx-archive` 的步骤 2（检查 artifact 完成度）后插入最终审查：

```
openspec status → 安全扫描 → 代码审查 → 检查 task 完成度 → ...
```

## 项目专属检查（trading-agents）

基于 AGENTS.md 的约定规范：

- **时间戳**：检查是否使用 `Date.now()`（Unix 毫秒）而非 `Date.now() / 1000`（秒）
- **交易对格式**：硬编码的交易对应为 `"EXCHANGE:BASE/QUOTE"` 格式（如 `"ALPACA:BTC/USD"`），而非 `"BTC/USD"`
- **K 线周期**：检查 K 线周期是否使用 branded string 类型，而非裸 `string`
- **数据源插件命名**：新增插件包名是否遵循 `market-data-{source}-plugin` 格式
- **app 内部目录**：后端文件是否在 `server/` 下，前端文件是否在 `web/` 下
- **数据格式**：检查跨层数据传递是否正确使用 shared 层定义的类型而非本地重复定义

## 常见遗漏（Red Flags）

| 信号 | 应该检查什么 |
|------|-------------|
| 变更包含 `package.json` 修改 | 检查新增依赖的许可证、安全记录 |
| 变更仅包含 `export` 添加 | 确认导出的符号都有 TSDoc |
| 变更涉及 `.env` 附近 | 检查是否有密钥硬编码 |
| 变更涉及 `setTimeout`/`setInterval` | 检查定时器是否正确清理 |
| 变更涉及 `new Promise` | 检查是否 resolve/reject 都可能被漏掉 |
| 变更包含 TODO/FIXME 注释 | 确保不是遗漏的安全/正确性问题 |
| 变更文件 >200 行 | 重点检查是否缺少模块拆分 |

## 常见漏报与对策

| 漏报场景 | 根因 | 对策 |
|----------|------|------|
| 有 TSDoc 块但缺 @param/@returns | 看到 `/** */` 就跳过，没验证内容 | **强制规则**：每个 TSDoc 块必须逐标签检查完整性 |
| 类型安全的代码在测试文件中大量 `any` | 审查时自动降级，但未区分测试/生产 | 区分文件类型：`*.test.ts` 中 `as any` → Minor，`*.ts` 中 → Important |
| 新增文件未检查文件放置层级 | 只检查 diff 内容，不检查目录 | 每个新增文件对照 AGENTS.md 的 workspace 目录约定 |
| 性能问题只检查同步 I/O，忽略异步链 | 只搜索 `readFileSync` 等关键词 | 同时检查 Promise.all 是否可能被单个慢请求阻塞 |
| 错误处理只检查空 catch，忽略无 catch | 只检查 `catch { }` 模式 | 同时检查 `async function` 中是否有未处理的 await |

