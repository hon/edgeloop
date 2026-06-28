## Why

项目从 "trading-agents" 更名为 "edgeloop"，反映项目定位从"交易代理"演进为"边缘循环策略执行平台"。当前项目处于单人开发初期，改名成本最低。

## What Changes

- 项目根包名: `trading-agents` → `edgeloop`
- 所有子包 scope: `@hon/trading-agents/xxx` → `@hon/edgeloop/xxx`
- 核心类型包: `@hon/trading-agents-types` → `@hon/edgeloop-types`
- 数据库名: `trading_agents` → `edgeloop`
- Git 远程仓库: `git@github.com:hon/trading-agents.git` → `git@github.com:hon/edgeloop.git`
- 项目根目录: `trading-agents/` → `edgeloop/`
- 所有文档、README、openspec 归档中引用的包名/项目名同步更新
- Docker 容器名: `ta-postgres` → `edgeloop-postgres`

**无 API/接口行为变更**，纯改名操作，对运行时无影响。

## Capabilities

### New Capabilities

无新功能——本次变更是纯改名（rename/rebrand），不引入新能力。

### Modified Capabilities

项目全部现有能力均受 package name 变更影响：
- `market-interface--data` → 包引用名更新
- `strategy-signal--scanner` → 包引用名更新  
- `data-storage--sync-engine` → 包引用名 + 数据库连接串更新
- `shared--core-types` → 包引用名更新
- `shared--errors` → 包引用名更新
- `shared--telemetry` → 包引用名更新
- `apps--dashboard--scanner-ui` → 包引用名更新
- `apps--admin` → 包引用名更新

以上均为 import path / package.json 中 `name` 字段的字符串替换，无接口契约变化。

## Impact

| 层面 | 影响范围 | 文件数 |
|------|---------|-------|
| package.json (根 + 子包) | `name` + `--filter` 引用 + workspace 依赖 | 10 个 |
| TypeScript 源码 import | `@hon/trading-agents/xxx` → `@hon/edgeloop/xxx` | ~50 个 |
| 数据库连接串 | `trading_agents` → `edgeloop` | ~15 个 |
| Docker 配置 | 容器名 + 数据库名 | 1 个 |
| Git remote | 仓库 URL | 1 个 |
| 文档/README/openspec 归档 | 包名、项目名引用 | ~60 个 |
| 构建产物 (`dist/`) | 需清理后重新构建 | 若干 |

**风险**：替换后必须运行 typecheck + 全量测试验证无遗漏引用；`pnpm-lock.yaml` 需要重新生成。
