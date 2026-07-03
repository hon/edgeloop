# 7+1 维代码审查检查清单

> 从 code-reviewer SKILL.md 提取。用法：对每个变更文件依次检查以下 7+1 个维度（维度 8 仅 UI 变更适用）。

---

### 维度 1: 安全审查（聚合）

| 检查项 | 如何判断 | 级别 |
|--------|---------|------|
| security-scanner CRITICAL 项 | 从聚合报告中提取 | Critical |
| security-scanner HIGH 项 | 从聚合报告中提取 | Important |
| 新增的 fetch 调用是否用 HTTPS | 搜索 `fetch("http://` 或 `fetch('http://` | Important |

### 维度 2: 架构边界（聚合）

| 检查项 | 如何判断 | 级别 |
|--------|---------|------|
| arch-guardian ERROR 项 | 从聚合报告中提取 | Critical |
| arch-guardian WARN 项 | 从聚合报告中提取 | Important |
| 新增文件是否放在正确层级目录 | 对照 AGENTS.md 的 workspace 目录约定 | Important |

### 维度 3: TSDoc 文档完整性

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

### 维度 4: 类型安全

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

### 维度 5: 错误处理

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

### 维度 6: 性能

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

### 维度 7: 代码风格与项目约定

| 检查项 | 搜索模式 | 级别 |
|--------|---------|------|
| 魔法数字 | `= [0-9]{3,}` 非 0/1/2 且无明显上下文 | Minor |
| 导出常量命名 | `export const` + camelCase（应 UPPER_SNAKE_CASE） | Minor |
| 函数圈复杂度过高 | 嵌套 if >3 层 或 switch >5 分支 或函数 >50 行 | Minor |
| 未使用变量 | `unusedVar` 或 TypeScript 编译会警告的 | Minor |
| 交易对格式 | 硬编码字符串如 `"BTC/USD"` 应为 `"EXCHANGE:BTC/USD"` | Important |
| 时间戳格式 | 使用 `Date.now() / 1000`（秒）而非 `Date.now()`（毫秒） | Important |
| K 线周期格式 | 裸 `string` 而非 branded type `KlineInterval` | Minor |

### 维度 8: 设计合规（UI 变更适用）

> 仅当变更涉及 UI 文件时执行。检查时加载 `taste-skill` 并对照 `DESIGN.md` 逐条验证。

| 检查项 | 如何判断 | 级别 |
|--------|---------|------|
| 色板使用 CSS 变量 | 搜索新增的色值（`#xxx`、`oklch(...)`、`rgb(...)`）是否对应 `--bg`/`--fg`/`--brand`/`--surface`/`--border` 等变量；硬编码 → 对照 DESIGN.md §2 是否新增了必要色值 | Important |
| 卡片阴影 | `.rounded-lg` 或卡片容器 div 是否缺少 `shadow-[var(--shadow-card)]`；DESIGN.md §4 要求卡片有阴影 | Important |
| 间距遵守 4px 网格 | `p-*`/`m-*`/`gap-*` 值均为 4 的倍数（Tailwind 中 `p-1`=4px, `p-2`=8px 等符合）；存在 `p-3`(12px) 是 4 的倍数 | Minor |
| 留白优先于边框 | DESIGN.md §5：信息块间用间距分隔而非 `border`；新增 `border` 是否可以用 `gap` 替代 | Minor |
| 品牌色仅用于交互元素 | `--brand` 是否用于 CTA、链接、焦点态；大面积品牌色背景 → 告警 | Minor |
| 暗色模式兼容 | 新增颜色变量是否在 CSS 中同时定义了亮色/暗色值 | Minor |
| 排版角色合规 | 新增文本元素的字号/字重/行高是否匹配 DESIGN.md §3 的角色定义（H1/H2/H3/正文/小字/数据/标签） | Minor |
| 数据列等宽对齐 | 数值列是否缺少等宽字体 `font-mono` 或 `text-right` 对齐；DESIGN.md §7 要求数据用等宽字体对齐 | Minor |
