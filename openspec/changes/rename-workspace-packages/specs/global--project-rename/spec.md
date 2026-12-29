# Spec Delta

## MODIFIED Requirements

### Requirement: SHALL 包名命名规范遵守新规约

**FROM:** `@hon/trading-agents/{scope}` | `@hon/trading-agents-types`
**TO:** `@hon/edgeloop-{scope}` | `@hon/edgeloop-types`

所有 workspace 子包的 `package.json` 中的 `name` 字段 SHALL 更新为新命名规范的对应值。
所有子包的 `package.json` 中的 `dependencies`/`devDependencies` 引用的 workspace 包名 SHALL 同步更新。

#### Scenario: 底层包名已更新

- **WHEN** 查看 `src/shared/core-types/package.json`
- **THEN** `name` SHALL 为 `@hon/edgeloop-types`（原 `@hon/trading-agents-types`）

#### Scenario: 中间层包名已更新

- **WHEN** 查看 `src/market-interface/data/package.json`
- **THEN** `name` SHALL 为 `@hon/edgeloop-market-data`（原 `@hon/trading-agents/market-data`）
- **AND** 其 `dependencies` 中的 `@hon/trading-agents-types` SHALL 更新为 `@hon/edgeloop-types`

#### Scenario: 上层包名已更新

- **WHEN** 查看 `src/strategy-signal/strategy-runner/package.json`
- **THEN** `name` SHALL 为 `@hon/edgeloop-strategy-runner`（原 `@hon/trading-agents/scanner`）
- **AND** 其 `dependencies` 中的所有 `@hon/trading-agents/*` 引用 SHALL 更新为 `@hon/edgeloop-*`

#### Scenario: 应用层包名已更新

- **WHEN** 查看 `src/apps/admin/web/package.json`
- **THEN** `name` SHALL 为 `@hon/edgeloop-admin`（原 `@hon/trading-agents/scanner-ui`）

### Requirement: 源码 import 路径

所有 TypeScript 源码中 `from '@hon/trading-agents/...'` 和 `from '@hon/trading-agents-types'` 的 import 语句 SHALL 更新为对应 `@hon/edgeloop-...` 和 `@hon/edgeloop-types`。

#### Scenario: 核心类型 import 已更新

- **WHEN** 搜索源码中 `from '@hon/trading-agents-types'`
- **THEN** SHALL 返回 0 条匹配（排除 `node_modules` 和 `.git`）

#### Scenario: 业务包 import 已更新

- **WHEN** 搜索源码中 `from '@hon/trading-agents/'`
- **THEN** SHALL 返回 0 条匹配（排除 `node_modules` 和 `.git`）

### Requirement: npm scripts 中的 --filter 引用 SHALL 更新

`package.json` 中所有 `--filter @hon/trading-agents/*` 和 `--filter @hon/trading-agents-types` 的脚本 SHALL 更新为对应 `@hon/edgeloop-*` 和 `@hon/edgeloop-types`。

#### Scenario: 构建脚本已更新

- **WHEN** 查看 `package.json` 中的 `scripts`
- **THEN** 所有 `--filter @hon/trading-agents/` SHALL 替换为 `--filter @hon/edgeloop-`
