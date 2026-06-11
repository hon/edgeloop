## Context

`openspec/specs/` 当前平铺组织，22 项 spec 目录/文件与 `src/` 的模块层级不对齐。开发者需要在平铺列表和源码树之间来回映射。

openspec CLI 的 spec 发现机制限制为 `openspec/specs/` 下的一级子目录，无法支持嵌套层级。因此采用**模块前缀命名规约**（`{module}--{submodule}--{name}`），在平铺结构中编码层级信息。

## Goals / Non-Goals

**Goals:**
- 所有 spec 名称通过前缀直观反映其所属的 `src/` 模块
- 建立团队规约，后续 `/opsx-propose` 生成的新 spec 也按此命名
- 更新 `AGENTS.md` 和 `openspec/config.yaml` 固化规约

**Non-Goals:**
- 不改变 spec 内容（Requirement / Scenario 保持不变）
- 不改变 `src/` 代码
- 不改变 openspec CLI 行为
- 不修改归档 changelog（历史记录保留原样）

## Decisions

### 命名规约：`{module}--{submodule}--{name}`

模块路径与 spec 名的映射规则：

| src 路径 | spec 名 |
|----------|---------|
| `market-interface/plugins/*` | `market-interface--{name}` |
| `market-interface/data/` | `market-interface--data` |
| `strategy-signal/scanner/` | `strategy-signal--scanner` |
| `strategy-signal/scanner/*` | `strategy-signal--scanner--{name}` |
| `data-storage/sync-engine/*` | `data-storage--sync-engine--{name}` |
| `apps/dashboard/*` | `apps--dashboard--{name}` |
| `shared/core-types/` | `shared--core-types` |
| `shared/*` | `shared--{name}` |
| 跨模块/顶层 | 保持原样（如 `architecture-overview.md`） |

**分隔符选择 `--`**：kebab-case 天然用 `-`，双横线 `--` 在视觉上清晰分隔模块前缀与具体名称，且不会与 kebab-case 冲突。

**级数限制**：最多 3 段（`{module}--{submodule}--{name}`），超过 3 层的路径只取前三段有意义的信息。当前没有需要超过 3 层的情况。

### 重命名对照表

| 当前 | 新名称 | 映射路径 |
|------|--------|---------|
| `auto-sync/` | `data-storage--sync-engine--auto-sync/` | `data-storage/sync-engine/auto-sync/` |
| `bollinger/` | `strategy-signal--scanner--bollinger/` | `strategy-signal/scanner/indicators/bollinger/` |
| `data-types/` | `shared--core-types/` | `shared/core-types/` |
| `error-handling/` | `shared--error-handling/` | `shared/` (cross-cutting) |
| `local-market-data-sync.md` | `data-storage--sync-engine--local-sync/` | `data-storage/sync-engine/local-sync/` (file→dir) |
| `macd/` | `strategy-signal--scanner--macd/` | `strategy-signal/scanner/indicators/macd/` |
| `market-data/` | `market-interface--data/` | `market-interface/data/` |
| `okx-plugin/` | `market-interface--okx-plugin/` | `market-interface/plugins/okx-plugin/` |
| `rsi/` | `strategy-signal--scanner--rsi/` | `strategy-signal/scanner/indicators/rsi/` |
| `scanner/` | `strategy-signal--scanner/` | `strategy-signal/scanner/` |
| `scanner-error-retry/` | `strategy-signal--scanner--error-retry/` | `strategy-signal/scanner/error-retry/` |
| `scanner-scan-progress/` | `strategy-signal--scanner--scan-progress/` | `strategy-signal/scanner/scan-progress/` |
| `scanner-ui/` | `apps--dashboard--scanner-ui/` | `apps/dashboard/scanner-ui/` |
| `stochastic/` | `strategy-signal--scanner--stochastic/` | `strategy-signal/scanner/indicators/stochastic/` |
| `sync-pagination/` | `data-storage--sync-engine--pagination/` | `data-storage/sync-engine/pagination/` |
| `sync-symbol-filter/` | `data-storage--sync-engine--symbol-filter/` | `data-storage/sync-engine/symbol-filter/` |
| `tickflow-plugin/` | `market-interface--tickflow-plugin/` | `market-interface/plugins/tickflow-plugin/` |

**保持不变（跨模块）：**
- `ai-coding-capability.md`
- `architecture-overview.md`
- `frontend-testing-strategy.md`
- `infrastructure/`
- `project-data-layout/`

### 内部引用更新

- `openspec/specs/scanner/spec.md` → 4 处路径引用：`specs/rsi` → `specs/strategy-signal--scanner--rsi` 等
- `openspec/specs/infrastructure/spec.md` → 1 处：`data-types` → `shared--core-types`

### 规约固化方式

- **`AGENTS.md`** — 在「约定规范」一节新增命名规约段落
- **`openspec/config.yaml`** — 在 `context` 字段添加规约说明，指导 AI 在 propose 阶段自动遵循

## Risks / Trade-offs

- **[命名冗长]** 前缀使 spec 名变长，如 `strategy-signal--scanner--bollinger` — 但具有自描述性，且 Tab 补全 / 搜索依然高效
- **[误用风险]** 开发者可能忘记遵循规约 — 通过 `openspec/config.yaml` 的 context 在 propose 阶段自动提醒
- **[历史归档]** 已归档的 change 中引用了旧 spec 路径 — 历史记录保留原样，不影响功能

## Migration Plan

1. 对每个 spec 目录执行 `mv old-name new-name`
2. 对 `local-market-data-sync.md`（单文件）转为目录 + `spec.md` 结构
3. 更新 scanner/spec.md 和 infrastructure/spec.md 中的交叉引用
4. 更新 AGENTS.md 和 openspec/config.yaml
5. `git mv` 记录重命名历史
