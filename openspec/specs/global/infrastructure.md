# 基础设施规范

## 概述
项目工程基础 — monorepo 配置、TypeScript 编译、构建工具、代码规范工具。

## 新增需求

### 需求: monorepo workspace

系统 SHALL 使用 pnpm workspace 管理多包项目。

- 根目录 `pnpm-workspace.yaml` SHALL 包含 `apps/*` 和 `packages/*` 两个 workspace 目录
- 根 `package.json` SHALL 声明 `private: true`，避免意外发布
- 各包通过 `workspace:*` 协议互相引用

### 需求: TypeScript 编译

系统 SHALL 使用 TypeScript 进行类型检查，使用 tsup 进行构建。

- 根 `tsconfig.json` SHALL 定义基础 `compilerOptions`，各包通过 `extends` 继承
- tsup 配置 SHALL 输出 CommonJS + ESM 双格式
- 类型声明文件 (`.d.ts`) SHALL 在构建时自动生成
- 各 workspace 包 SHALL 声明 `typecheck` 脚本（`tsc --noEmit`）；根 `pnpm typecheck` SHALL 先执行 `pnpm build` 产出全部 `.d.ts`（跨包类型来自各包 `dist/`），再 `pnpm -r --no-bail typecheck` 逐包检查；SHALL NOT 以根 `tsc --noEmit` 作为门禁
- 类型错误 SHALL 通过修正类型定义、tsconfig 或边界转换解决，SHALL NOT 用 `as any` / `@ts-ignore` / `@ts-expect-error` 压制

### 需求: 代码检查与格式化

系统 SHALL 使用 Biome 进行代码规范检查和格式化。

- SHALL 同时作为 linter 和 formatter，不额外引入 Prettier
- SHALL 使用 `biome.json` 配置文件
- 所有包共用同一套 Biome 配置

### 需求: 测试

系统 SHALL 使用 vitest 进行单元测试。

- 测试文件使用 `*.test.ts` 命名约定
- 各包可独立运行测试

### 需求: core-types 包发布

`packages/core-types` SHALL 发布为 `@hon/edgeloop-types`。

- SHALL 导出 `openspec/specs/shared--core-types/spec.md` 中定义的所有类型
- SHALL 是纯类型包，无运行时 JavaScript 逻辑

### 需求: market-data 包发布

`packages/market-data` SHALL 发布为 `@hon/edgeloop-market-data`。

- SHALL 导出 `DataSourcePlugin` 接口、`registry` 对象
- SHALL 使用 RxJS `Observable` 作为流式数据类型
- SHOULD 在构建时声明 `rxjs` 为 `peerDependency`

#### 场景: 构建所有包
- **WHEN** 执行 `pnpm build`（根目录）
- **THEN** 所有 workspace 包的 `dist/` 目录被生成，包含 `.cjs`、`.mjs`、`.d.ts` 文件

#### 场景: 运行单包测试
- **WHEN** 执行 `pnpm test --filter @hon/edgeloop-types`
- **THEN** 仅 `packages/core-types` 的测试被执行并通过
