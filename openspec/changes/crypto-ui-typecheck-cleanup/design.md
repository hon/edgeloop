## 设计决策

### 1. 修复策略：外科手术式，不动相邻逻辑

所有修改均为最小变更——只删除未使用导入、补必填字段、修正类型断言。严格遵循 AGENTS.md 的「外科手术式改动」准则：只改 user 要求的代码，不动相邻行/格式/注释。

### 2. `wrapperClassName` 死属性的处理

`TableView` 此前声明 `wrapperClassName` prop 但从未应用到 DOM，而 `TradingLedgerPage`/`TradingHistoryPage` 调用时传入了边框/背景样式。修复选择**真正应用**该属性到 `ge-wrapper` 容器（`className={`ge-wrapper ${wrapperClassName}`.trim()}`），而非删除 prop——因为调用方依赖其视觉效果。这同时修复了一个潜在视觉缺陷（样式静默丢失）。

### 3. Lexical 类型断言的安全性

RichEditor 中对 `tag`/`f` 的 `as TextFormatType` / `as HeadingTagType` 断言是安全的：
- `['bold','italic','underline','strikethrough']` 字面量数组正是 `TextFormatType` 的全体成员
- `FormatButton`/`BlockButton` 的 `tag` 来自按钮的 `value`，值为字面量格式/标题标签

这些断言是精确的类型收窄，而非 `any`/`@ts-ignore` 抑制——符合项目「禁止类型错误抑制」的硬约束。

### 4. 依赖修复的副作用

补 `@hon/edgeloop-types: workspace:*` 后需 `pnpm install --force` 重建 node_modules 软链，并确保 `core-types` 的 `dist/` 已构建（`build` 产物 gitignored，不提交）。这是 pnpm 严格 workspace 布局的固有问题，已沉淀为 `lesson-039`。
