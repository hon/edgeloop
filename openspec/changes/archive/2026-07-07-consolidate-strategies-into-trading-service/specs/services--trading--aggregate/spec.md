# trading 聚合服务

> 交易域的轻量后端路由聚合服务。单 Fastify 进程承载策略 CRUD、交易日志、盘前评分等功能模块，避免 nanoservice 反模式。

## ADDED Requirements

### Requirement: 聚合服务入口

trading 服务 SHALL 作为单一 Fastify 进程启动，监听配置端口（默认 3003），注册所有交易域路由模块。

#### Scenario: 服务正常启动
- **WHEN** 执行 `node dist/index.cjs` 且 `TRADING_PORT`、`DATABASE_URL`、`DEFAULT_USER_ID` 已设置
- **THEN** Fastify 服务在指定端口监听，输出启动日志

#### Scenario: 缺少必需环境变量
- **WHEN** 执行启动但 `DATABASE_URL` 未设置
- **THEN** 进程以非零退出码退出，输出错误信息

### Requirement: 路由模块注册

trading 服务 SHALL 通过 Fastify `register` 插件机制加载各路由模块，每个模块独立管理自己的端点前缀。

#### Scenario: strategies 路由模块注册
- **WHEN** 服务启动
- **THEN** `GET /api/strategies`、`POST /api/strategies` 等端点可用

### Requirement: 健康检查

trading 服务 SHALL 提供 `GET /health` 端点返回服务运行状态。

#### Scenario: 健康检查返回正常
- **WHEN** 请求 `GET /health`
- **THEN** 返回 `{ status: 'ok', timestamp: <unix_ms> }`

### Requirement: CORS 支持

trading 服务 SHALL 允许跨域请求，使各市场前端能正常调用。

#### Scenario: 期权请求通过
- **WHEN** 发送 `OPTIONS /api/strategies`
- **THEN** 返回 204，含 `Access-Control-Allow-Origin: *` 等 CORS 头

### Requirement: 包信息

trading 服务的包信息 SHALL 定义如下：

- 包名：`@hon/edgeloop/service-trading`
- 入口：`server/index.ts`
- 端口环境变量：`TRADING_PORT`（默认 3003）
- 必需环境变量：`DATABASE_URL`、`DEFAULT_USER_ID`
