## Why

当前 `openspec/specs/` 下的 spec 目录按功能平铺（如 `bollinger/`、`tickflow-plugin/`、`scanner-ui/`），与 `src/` 的模块层级（`strategy-signal/scanner/`、`market-interface/plugins/`、`apps/dashboard/`）不对齐。开发者需要在平铺列表和源码树之间来回映射，增加认知负担。

本次变更为所有 spec 名称添加模块前缀，使 spec 名称直观反映其所属模块，后续 `/opsx-propose` 生成新 spec 时也沿用同一规约。

## What Changes

- **重命名 18 个 spec 目录/文件**，按 `{module}--{submodule}--{name}` 前缀规约重命名
- **更新 5 处内部交叉引用**（`scanner/spec.md` 中 4 处、`infrastructure/spec.md` 中 1 处）
- **更新 `AGENTS.md`**，在「约定规范」中固化命名规约
- **更新 `openspec/config.yaml`**，添加 project context 指导 AI 遵循命名规约
- 不修改任何 spec 的 **需求内容**（Requirement / Scenario），仅路径变化
- 不修改 `src/` 下的任何代码

## Capabilities

### New Capabilities

无新增 capability。本次仅重命名已有 spec，需求内容不变。

### Modified Capabilities

无需求变更。所有 spec 的 Requirement / Scenario 保持原样。

## Impact

- `openspec/specs/` — 18 个目录/文件重命名，5 处内部交叉引用更新
- `AGENTS.md` — 新增命名规约段落
- `openspec/config.yaml` — 新增 project context 指导
- 不受影响：`src/` 代码、`openspec/changes/` 归档变更、`.opencode/skills/`（其中的模式匹配引用无需更新）
- 不涉及代码变更，无需回滚策略
