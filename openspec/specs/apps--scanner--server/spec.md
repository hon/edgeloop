---
status: deprecated
deprecated_at: 2026-06-23
deprecated_reason: "Scanner 代码已迁至 src/services/scanner/，内容已被 services--scanner/spec.md 完全覆盖"
superseded_by: "services--scanner/spec.md"
---

# Scanner 服务器规范

## Purpose

Scanner 是 edgeloop 的 `services/` 共享服务层服务，提供交易标的后端扫描。基于 Fastify，通过 `ai-orchestrator` HTTP API 获取标的列表，通过 `Strategy Runner` HTTP API 执行规则扫描。

> 代码位置：`src/services/scanner/`（原 `src/apps/scanner/`，2026-06-23 迁入 services/ 层）

## Requirements

### Requirement: 扫描指定标的

Scanner SHALL 提供扫描指定标的列表的能力。通过 HTTP 调用 Strategy Runner 执行扫描。

#### Scenario: 同步扫描
- **WHEN** POST /scan 请求携带 symbols、interval、from、to、rules
- **THEN** 通过 Strategy Runner HTTP API 执行扫描并返回匹配结果

### Requirement: 全量标的扫描

Scanner SHALL 通过 ai-orchestrator 自动发现全量标的，然后逐一执行扫描规则。

#### Scenario: 全量扫描（同步）
- **WHEN** POST /api/scan-all 请求携带 source、rules
- **THEN** 先通过 orchestrator 获取标的列表，再逐标执行扫描

#### Scenario: 全量扫描（SSE 流式）
- **WHEN** POST /api/scan-all/stream 请求携带 source、rules
- **THEN** 通过 SSE 流式推送扫描进度和匹配结果

### Requirement: 标的列表来源

Scanner SHALL 通过 ai-orchestrator HTTP API 获取可用标的列表，不得直接依赖 `@hon/edgeloop/market-data`。

#### Scenario: 获取标的列表成功
- **WHEN** Scanner 需要获取全量标的列表
- **THEN** 调用 `GET <orchestrator-url>/api/v1/market/symbols?source=OKX`
- **THEN** 返回 SymbolDescriptor[] 类型数据

#### Scenario: Orchestrator 不可达
- **WHEN** orchestrator 服务不可达（网络超时/拒绝连接）
- **THEN** Scanner 抛出网络异常，由错误处理中间件捕获并返回 502
