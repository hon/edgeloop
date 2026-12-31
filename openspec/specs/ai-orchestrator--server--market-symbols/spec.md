# ai-orchestrator--server--market-symbols Specification

## Purpose
TBD - created by archiving change fix-scanner-boundary-violation. Update Purpose after archive.

## Requirements

### Requirement: 查询可用标的

编排层 SHALL 提供 `GET /api/v1/market/symbols?source=<string>` 端点，返回指定数据源下的所有可用标的列表。响应项 SHALL 包含 `exchange`、`symbol`，A 股标的 SHALL 附带可选 `name`（取 `stock_info.stock_name`，缺失时回退为 `instrument_id`）。

#### Scenario: 成功查询
- **WHEN** GET `/api/v1/market/symbols?source=TICKFLOW`（crypto）或 `source=PYTDX`（A 股）
- **THEN** 返回 `{ symbols: [{ exchange, symbol, name? }] }`，HTTP 200；crypto 项不含 `name`，A 股项 `name` 取 `stock_name`（为空则回退 `instrument_id`）

#### Scenario: 缺少 source 参数
- **WHEN** GET `/api/v1/market/symbols` 且未传 `source` 参数
- **THEN** HTTP 400，响应中包含错误描述

#### Scenario: 指定 source 无数据
- **WHEN** GET `/api/v1/market/symbols?source=UNKNOWN` 且该数据源无数据
- **THEN** 返回 `{ symbols: [] }`，HTTP 200

#### Scenario: 数据库查询异常
- **WHEN** 数据库查询抛出异常
- **THEN** HTTP 500，响应为通用错误描述（不含数据库原始错误信息）；原始错误仅记录在服务端日志

### Requirement: 查询实现

编排层 SHALL 通过直接 SQL 查询获取可用标的列表，不引入新的数据访问层依赖。crypto 数据源 SHALL 查询 `kline_crypto` 表；A 股数据源 SHALL 查询 `stock_info` 表。

#### Scenario: 查询 crypto 数据源
- **WHEN** source 对应 crypto 类型数据源（如 `OKX`、`TICKFLOW`）
- **THEN** 查询 `kline_crypto` 表，`SELECT DISTINCT exchange, symbol WHERE exchange = <source>`

#### Scenario: 查询 A 股数据源
- **WHEN** source 对应 A 股数据源（如 `PYTDX`）
- **THEN** 查询 `stock_info` 表，按 `data_source = <source>` 过滤，取 `instrument_id` 与 `stock_name`
