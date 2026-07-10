# TradingEngine gRPC Server

TradingEngine gRPC 服务器实现，将交易引擎核心能力（下单、撤单、查询等）暴露为 gRPC 网络接口。

## ADDED Requirements

### Requirement: gRPC service implementation
The system SHALL implement the tonic `TradingEngine` trait defined by `trading-engine.proto`, dispatching all 5 RPC methods to the appropriate core components (`OrderManager` / `BrokerRegistry` / `PgOrderStore`).

#### Scenario: ExecuteOrder dispatches to OrderManager
- **WHEN** a client sends an `ExecuteOrderRequest`
- **THEN** the server SHALL parse the request, construct `CreateOrderParams`, and call `OrderManager::execute_order()`
- **THEN** the server SHALL return an `OrderReply` with the resulting order status

#### Scenario: CancelOrder dispatches to OrderManager
- **WHEN** a client sends a `CancelOrderRequest`
- **THEN** the server SHALL look up the order and call `OrderManager::cancel_order()`
- **THEN** the server SHALL return a `CancelReply` with success status

#### Scenario: GetOrder returns order status
- **WHEN** a client sends a `GetOrderRequest`
- **THEN** the server SHALL call `OrderManager::get_order()` and return the current `OrderReply` status
- **THEN** if the order does not exist, the server SHALL return a gRPC NOT_FOUND error

#### Scenario: GetPositions queries BrokerRegistry
- **WHEN** a client sends a `GetPositionsRequest`
- **THEN** the server SHALL query the BrokerRegistry for the specified exchange and symbols
- **THEN** the server SHALL return a `PositionsReply`

#### Scenario: GetAccount queries BrokerRegistry
- **WHEN** a client sends a `GetAccountRequest`
- **THEN** the server SHALL query the BrokerRegistry for the specified exchange
- **THEN** the server SHALL return an `AccountReply`

### Requirement: Server binary entrypoint
The system SHALL provide a `server` binary target that starts a tonic gRPC server with configurable port, optional PostgreSQL persistence, structured logging, and graceful shutdown.

#### Scenario: Server starts on configured port
- **WHEN** the server binary is invoked with `--port 50052`
- **THEN** the gRPC server SHALL listen on port 50052

#### Scenario: Server starts on default port
- **WHEN** the server binary is invoked without `--port`
- **THEN** the gRPC server SHALL listen on default port 50051

#### Scenario: Graceful shutdown on SIGINT
- **WHEN** the server receives SIGINT (Ctrl+C)
- **THEN** the server SHALL initiate graceful shutdown, drain in-flight requests, and exit cleanly

#### Scenario: PostgreSQL persistence with --pg-url
- **WHEN** the server binary is invoked with `--pg-url postgres://...`
- **THEN** the server SHALL run sqlx migrations and create an `OrderManager` with PG persistence via `with_pg()`

#### Scenario: Human-readable logging by default
- **WHEN** the server starts without `--log-format`
- **THEN** the server SHALL use human-readable tracing output (compact format)

#### Scenario: JSON logging in production
- **WHEN** the server is invoked with `--log-format json`
- **THEN** the server SHALL output structured JSON logs for production ingestion

### Requirement: PM2 process management
The system SHALL be managed via PM2 with auto-restart, proper shutdown timeout, and environment-aware configuration.

#### Scenario: PM2 starts trading-engine on port 50051
- **WHEN** PM2 starts the trading-engine service
- **THEN** the service SHALL start on port 50051 with auto-restart enabled

#### Scenario: PM2 graceful shutdown on reload
- **WHEN** PM2 reloads the trading-engine service
- **THEN** the service SHALL handle SIGINT within `kill_timeout` (default 5000ms)

### Requirement: Server module testability
The `server` module SHALL be part of the lib crate (not the binary), allowing unit/integration tests of gRPC handlers without starting the full binary.

#### Scenario: Handler tests via tonic test helpers
- **WHEN** a test creates a `TradingEngineService` instance with mock dependencies
- **THEN** the test SHALL be able to call handler methods directly and verify responses
