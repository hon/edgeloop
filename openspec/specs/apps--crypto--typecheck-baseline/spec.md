# crypto-ui typecheck 基线

## Purpose

定义 `@hon/edgeloop-crypto-ui` 前端的 typecheck 门禁基线——任何提交不得引入新的 typecheck 错误。

## Requirements

### Requirement: crypto-ui typecheck 门禁

`pnpm --filter @hon/edgeloop-crypto-ui typecheck` SHALL 以 0 errors 退出。依赖 `@hon/edgeloop-types` 的 workspace 包 SHALL 在 `package.json` 的 `dependencies` 中显式声明 `"@hon/edgeloop-types": "workspace:*"`，避免 pnpm 严格布局下缺少 symlink 触发 TS2307 连锁错误（见 `lesson-039`）。

#### Scenario: 运行 typecheck
- **WHEN** 执行 `pnpm --filter @hon/edgeloop-crypto-ui typecheck`
- **THEN** 命令以 0 errors 退出（exit code 0）

### Requirement: 共享类型声明约定

`GridSchema` SHALL 保持非泛型接口，业务侧声明为 `const schema: GridSchema = {...}` 而非携带 `<TData>`。`TableView` 的 `wrapperClassName` prop SHALL 应用到 `ge-wrapper` 容器 DOM（`className={`ge-wrapper ${wrapperClassName}`.trim()}`）。

#### Scenario: 传入 wrapperClassName
- **WHEN** 调用方为 `TableView` 传入 `wrapperClassName`
- **THEN** 该类名应用到 `ge-wrapper` 容器，调用方的边框/背景样式生效

### Requirement: 禁止压制类型错误与非法导入

代码 SHALL NOT 使用 `as any`、`@ts-ignore`、`@ts-expect-error` 压制类型错误。测试 SHALL 使用顶层 `import` 访问 ESM 依赖，不得使用 `require()`。代码 SHALL NOT 声明未使用的导入、变量或函数参数（`TS6133`）。

#### Scenario: 测试中访问 ESM 依赖
- **WHEN** 测试需要访问 ESM 依赖
- **THEN** 使用顶层 `import` 而非 `require()`

#### Scenario: 禁止类型压制
- **WHEN** 出现类型错误
- **THEN** 修正类型而非使用 `as any` / `@ts-ignore` / `@ts-expect-error` 压制
