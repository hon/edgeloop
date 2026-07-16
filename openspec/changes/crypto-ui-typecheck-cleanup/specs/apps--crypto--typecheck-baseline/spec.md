## 规范：crypto-ui typecheck 基线

> 本规范定义 `@hon/edgeloop/crypto-ui` 前端的 typecheck 门禁基线——任何提交不得引入新的 typecheck 错误。

### 验收标准

- `pnpm --filter @hon/edgeloop/crypto-ui typecheck` 必须 **0 errors** 退出（exit code 0）。
- 所有依赖 `@hon/edgeloop-types` 的 workspace 包必须在 `package.json` 的 `dependencies` 中显式声明 `"@hon/edgeloop-types": "workspace:*"`（pnpm 严格布局要求），否则会因缺少 symlink 触发 TS2307 连锁错误（见 `lesson-039`）。
- grid-engine 的 `GridSchema` 为**非泛型接口**；业务侧声明应为 `const schema: GridSchema = {...}`，不再携带 `<TData>`。
- `TableView` 的 `wrapperClassName` prop **必须**应用到 `ge-wrapper` 容器 DOM（`className={`ge-wrapper ${wrapperClassName}`.trim()}`），调用方传入的边框/背景样式依赖此链路生效。

### 禁止项

- 禁止用 `as any` / `@ts-ignore` / `@ts-expect-error` 压制类型错误。
- 禁止在测试中使用 `require()` 访问 ESM 依赖；统一用顶层 `import`。
- 禁止声明未使用（`TS6133`）的导入、变量或函数参数。
