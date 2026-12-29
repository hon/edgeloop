# global--workspace-package-naming Specification

## Purpose

规定 edgeloop workspace 内所有子包使用合法两段式 scoped 包名（`@hon/edgeloop-<name>`），并保证内部依赖、源码 import、测试与构建配置在 Node ESM/Vitest 等解析器下行为一致。

## Requirements

### Requirement: workspace 包名 SHALL 使用合法两段式 scoped 命名

所有 workspace 子包的 `package.json` 中 `name` 字段 SHALL 匹配 `@scope/name` 两段式格式，即 `@hon/edgeloop-<name>`。SHALL NOT 使用三段式 `@hon/edgeloop/<name>`。

#### Scenario: 18 个子包命名合规

- **WHEN** 扫描 `src/**/package.json`（排除 `node_modules` 和 `dist`）
- **THEN** 每个包的 `name` SHALL 匹配正则 `^@[a-z0-9-]+/[a-z0-9-]+$`
- **AND** SHALL 不存在 `@hon/edgeloop/` 形式的包名

#### Scenario: TypeScript 包名保持不变

- **WHEN** 查看 `src/shared/core-types/package.json`
- **THEN** `name` SHALL 为 `@hon/edgeloop-types`（不添加 `-` 后的前缀变化）

### Requirement: 内部依赖声明 SHALL 使用新包名

所有子包 `package.json` 的 `dependencies` 与 `devDependencies` 中对 workspace 包的引用 SHALL 使用 `@hon/edgeloop-<name>` 新包名，且版本范围 SHALL 保持 `workspace:*`。

#### Scenario: 依赖键无旧包名

- **WHEN** 搜索 `src/**/package.json` 中的 `"@hon/edgeloop/`
- **THEN** SHALL 返回 0 条匹配

#### Scenario: 依赖键使用新包名

- **WHEN** 查看 `src/ai-orchestrator/server/package.json`
- **THEN** 其依赖 SHALL 包含 `@hon/edgeloop-errors`、`@hon/edgeloop-telemetry`、`@hon/edgeloop-market-data-sync`、`@hon/edgeloop-shared-auth`，版本均 SHALL 为 `workspace:*`

### Requirement: 源码与测试中的 import SHALL 使用新包名

`src/`、`scripts/`、`ecosystem.config.js`、Vite/Vitest 配置中的 import、`vi.mock`、alias key SHALL 全部使用新包名。

#### Scenario: 源码无旧三段式引用

- **WHEN** 搜索 `src scripts ecosystem.config.js` 中的 `@hon/edgeloop/`
- **THEN** SHALL 返回 0 条匹配（排除 `node_modules` 和 `dist`）

#### Scenario: Vitest 可解析新包名

- **WHEN** 在 `src/ai-orchestrator/server` 运行 `pnpm exec vitest run src/routes/admin.e2e.test.ts`
- **THEN** 测试文件 SHALL 能成功加载 `@hon/edgeloop-errors` 等 workspace 包，不再出现 `Cannot find package '@hon/edgeloop/errors'`

### Requirement: npm scripts 与 pnpm filter SHALL 使用新包名

根 `package.json` 中所有 `pnpm --filter` 脚本 SHALL 指向新包名，且 SHALL 与实际存在的 workspace 包名一致。

#### Scenario: filter 脚本包名已更新

- **WHEN** 查看根 `package.json` 的 `scripts`
- **THEN** 所有 `--filter @hon/edgeloop/` SHALL 替换为对应 `--filter @hon/edgeloop-`
- **AND** 每个 filter 目标 SHALL 能在 workspace 子包 `name` 中找到

#### Scenario: scanner 构建脚本指向正确包

- **WHEN** 运行 `pnpm --filter @hon/edgeloop-service-scanner build`
- **THEN** pnpm SHALL 能找到并构建 `src/services/scanner`

### Requirement: pnpm 安装布局 SHALL 与两段式包名一致

重新安装后，workspace 包 SHALL 在 Node 解析路径下以两段式 scoped 包形式链接（如 `node_modules/@hon/edgeloop-errors`），SHALL NOT 出现 `node_modules/@hon/edgeloop/` 嵌套目录。

#### Scenario: Node ESM 可解析新包名

- **WHEN** 在 `src/ai-orchestrator/server` 执行 `node --input-type=module -e "import('@hon/edgeloop-errors').then(()=>console.log('ok'))"`
- **THEN** 输出 SHALL 为 `ok`，不抛 `ERR_UNSUPPORTED_DIR_IMPORT`

#### Scenario: 锁文件与安装同步

- **WHEN** 执行 `pnpm install --frozen-lockfile`
- **THEN** 命令 SHALL 成功（退出码 0）

### Requirement: 活跃文档与 spec 引用 SHALL 更新

活跃文档（`README.md`、`AGENTS.md`、`DESIGN.md`、各包 README、`knowledge/INDEX.md`）与 `openspec/specs/` 非归档文件中的旧包名引用 SHALL 更新为新包名。

#### Scenario: 活跃 specs 无旧三段式包名

- **WHEN** 搜索 `openspec/specs` 中非 `.archived` 文件里的 `@hon/edgeloop/`
- **THEN** SHALL 返回 0 条匹配

#### Scenario: 历史文档保持原样

- **WHEN** 查看带日期的历史计划文档（`docs/superpowers/plans/`、`docs/superpowers/specs/`）与 `openspec/changes/archive/`
- **THEN** SHALL 不被批量改写
