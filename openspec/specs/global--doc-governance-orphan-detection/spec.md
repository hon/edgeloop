# global--doc-governance-orphan-detection Specification

## Purpose

定义 Spec Orphan 检测脚本的检测逻辑、持久化状态 schema、dry-run 模式和 CTO 治理流程。该脚本是 `doc-governance.md` 治理政策的自动化实现，位于 `.opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts`。

本文档为全局治理工具 spec，使用 `global--` 前缀豁免于路径映射检测。

## Requirements
### Requirement: Spec Orphan 检测脚本 SHALL 实现 2 级回退路径检测

检测脚本 SHALL 对每个非豁免 spec 执行主路径检测，主路径不存在时回退到父路径检测，仅在两级路径均不存在时标记 orphan。

#### Scenario: 3 段式 spec 主路径存在

- **WHEN** spec 名为 `market-interface--data`，主路径 `src/market-interface/data/` 存在
- **THEN** spec 保持 active，不标记 orphan

#### Scenario: 3 段式 spec 主路径不存在但父路径存在

- **WHEN** spec 名为 `strategy-signal--strategy-runner--bollinger`，主路径 `src/strategy-signal/strategy-runner/bollinger/` 不存在，但父路径 `src/strategy-signal/strategy-runner/` 存在
- **THEN** spec 保持 active，记录 INFO「功能级 spec，无独立代码目录」

#### Scenario: 3 段式 spec 主路径和父路径均不存在

- **WHEN** spec 名为 `market-interface--deprecated-source`，主路径和父路径均不存在
- **THEN** spec 标记 orphan，写入 `firstDetectedAt`

#### Scenario: 1 段式 spec 主路径不存在且无回退路径

- **WHEN** spec 名为单段式且主路径不存在
- **THEN** spec 直接标记 orphan，`fallbackChecked` 字段为 null

### Requirement: 持久化状态文件 SHALL 符合 §3.5 定义的 JSON Schema

`knowledge/meta/doc-governance-state.json` SHALL 包含 `lastScanAt`、`orphans`（含 `firstDetectedAt`、`pathChecked`、`fallbackChecked`、`reason`、`status`）、`deprecated`（含 `deprecatedAt`、`archived`）字段。

#### Scenario: 状态文件初始化

- **WHEN** 状态文件不存在
- **THEN** 脚本创建带有空 `orphans` 和 `deprecated` map 的初始模板

#### Scenario: 状态文件 schema 校验

- **WHEN** 状态文件存在但缺少必需字段
- **THEN** 脚本报错并退出，不执行扫描

### Requirement: 检测脚本 SHALL 支持 dry-run 模式

`--dry-run` 模式下脚本 SHALL 执行完整检测但不修改状态文件，仅输出预期变更的报告。

#### Scenario: dry-run 首次扫描

- **WHEN** 以 `--dry-run` 运行，状态文件为空
- **THEN** 脚本输出预期会标记的 orphan 列表，不写入状态文件
