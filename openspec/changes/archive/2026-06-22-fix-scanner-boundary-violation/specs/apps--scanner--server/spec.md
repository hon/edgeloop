# Scanner 服务器规范（修改部分）

## 概述

Scanner 后端的架构约束变更：移除对 `market-interface` 层的直接依赖，改为通过 `ai-orchestrator` HTTP API 获取标的列表。

## ADDED Requirements

### Requirement: 通过 ai-orchestrator 获取标的列表

Scanner SHALL 通过 ai-orchestrator 的 HTTP API 获取可用标的列表，不得直接依赖 `@hon/edgeloop/market-data`。

#### Scenario: 获取标的列表成功
- **WHEN** Scanner 需要获取全量标的列表
- **THEN** 调用 `GET <orchestrator-url>/api/v1/market/symbols?source=OKX`
- **THEN** 返回 `SymbolDescriptor[]` 类型数据

#### Scenario: Orchestrator 返回错误
- **WHEN** orchestrator 返回非 200 状态码
- **THEN** Scanner 抛出可识别的异常，由错误处理中间件捕获并返回 502

#### Scenario: Orchestrator 不可达
- **WHEN** orchestrator 服务不可达（网络超时/拒绝连接）
- **THEN** Scanner 抛出网络异常，由错误处理中间件捕获并返回 502
