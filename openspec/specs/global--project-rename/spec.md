# global--project-rename Specification

## Purpose
TBD - created by archiving change project-rename-to-edgeloop. Update Purpose after archive.
## Requirements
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

### Requirement: 数据库名 SHALL 更新

数据库名称 `trading_agents` SHALL 全局替换为 `edgeloop`。

#### Scenario: docker-compose 数据库名已更新

- **WHEN** 查看 `docker-compose.yml`
- **THEN** `POSTGRES_DB` 的值 SHALL 为 `edgeloop`

#### Scenario: 源码连接串已更新

> 历史场景（2026-06 重命名时期）。2026-12-31 起运行时源码内的硬编码连接串已**全部移除**，此场景仅作重命名历史记录，数据库连接串规范以 `openspec/specs/global--database-url-config/spec.md` 为准。

- **WHEN** 搜索源码中的数据库连接字符串
- **THEN** 重命名当时所有硬编码的 `postgres://ta:ta_dev@localhost:5432/trading_agents` 更新为 `postgres://ta:ta_dev@localhost:5432/edgeloop`
- **AND** 当前 `src/` 运行时代码中 SHALL NOT 再出现该类硬编码连接串（已由 `global--database-url-config` 取代；测试夹具与 TSDoc 示例除外）

### Requirement: Docker 容器名 SHALL 更新

Docker 容器名 `ta-postgres` SHALL 更新为 `edgeloop-postgres`。

#### Scenario: 容器名已更新

- **WHEN** 查看 `docker-compose.yml` 中 `container_name`
- **THEN** 其值 SHALL 为 `edgeloop-postgres`

### Requirement: 项目根 package name SHALL 更新

根 `package.json` 的 `name` 字段 SHALL 从 `trading-agents` 更新为 `edgeloop`。

#### Scenario: 根包名已更新

- **WHEN** 查看根 `package.json`
- **THEN** `name` SHALL 为 `edgeloop`

### Requirement: npm scripts 中的 --filter 引用 SHALL 更新

`package.json` 中所有 `--filter @hon/trading-agents/*` 和 `--filter @hon/trading-agents-types` 的脚本 SHALL 更新为对应 `@hon/edgeloop-*` 和 `@hon/edgeloop-types`。

#### Scenario: 构建脚本已更新

- **WHEN** 查看 `package.json` 中的 `scripts`
- **THEN** 所有 `--filter @hon/trading-agents/` SHALL 替换为 `--filter @hon/edgeloop-`

### Requirement: 根目录名 SHALL 更新

项目根目录 `trading-agents/` SHALL 重命名为 `edgeloop/`。

#### Scenario: 目录已重命名

- **WHEN** 查看父目录
- **THEN** 根目录名 SHALL 为 `edgeloop`

### Requirement: Git 远程仓库 URL SHALL 更新

Git remote `origin` 的 URL SHALL 从 `git@github.com:hon/trading-agents.git` 更新为 `git@github.com:hon/edgeloop.git`。

#### Scenario: 远程 URL 已更新

- **WHEN** 执行 `git remote get-url origin`
- **THEN** 输出 SHALL 为 `git@github.com:hon/edgeloop.git`

### Requirement: 文档与 README 引用 SHALL 更新

所有 README.md、openspec 归档、docs 目录中的项目名和包名引用 SHALL 同步更新。

#### Scenario: AGENTS.md 已更新

- **WHEN** 搜索 AGENTS.md 中的 `trading-agents`
- **THEN** 除项目背景描述相关的历史记录外，SHALL 无 `trading-agents` 引用

#### Scenario: README 已更新

- **WHEN** 查看各子包 README.md
- **THEN** 头部标题中的 `@hon/trading-agents/` SHALL 更新为 `@hon/edgeloop-`

