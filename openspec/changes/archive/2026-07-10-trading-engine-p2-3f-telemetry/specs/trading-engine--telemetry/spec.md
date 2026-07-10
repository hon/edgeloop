# TradingEngine Telemetry

交易引擎可观测性，提供 Prometheus 指标暴露、gRPC 拦截器、tracing span 埋点。

## ADDED Requirements

### Requirement: Prometheus metrics registry
The system SHALL maintain a global Prometheus metrics registry with standardized label naming.

#### Scenario: Registry created at startup
- **WHEN** the server starts
- **THEN** the metrics registry SHALL be initialized with default metrics

### Requirement: gRPC request counting
The system SHALL track total gRPC requests per method with success/failure labels.

#### Scenario: Counter incremented on each request
- **WHEN** a client calls `ExecuteOrder`
- **THEN** the `trading_engine_requests_total{method="ExecuteOrder"}` counter SHALL be incremented

#### Scenario: Counter incremented on success
- **WHEN** the request completes successfully
- **THEN** `trading_engine_requests_total{method="ExecuteOrder",status="ok"}` SHALL be incremented

#### Scenario: Counter incremented on failure
- **WHEN** the request fails with a gRPC error
- **THEN** `trading_engine_requests_total{method="ExecuteOrder",status="error"}` SHALL be incremented

### Requirement: Request latency histogram
The system SHALL track gRPC request latency with configurable buckets.

#### Scenario: Histogram recorded per request
- **WHEN** a gRPC call completes
- **THEN** `trading_engine_request_duration_ms{method="ExecuteOrder"}` SHALL record the elapsed time in milliseconds

### Requirement: Metrics HTTP endpoint
The system SHALL expose a `/metrics` HTTP endpoint on a configurable port (default 50052) returning Prometheus text format.

#### Scenario: Metrics endpoint returns text
- **WHEN** a GET request is sent to `localhost:50052/metrics`
- **THEN** the server SHALL return HTTP 200 with Content-Type `text/plain`
- **THEN** the body SHALL contain all registered metrics in Prometheus text format

### Requirement: Tracing instrumentation
The system SHALL add `#[instrument]` spans to key operations for distributed tracing.

#### Scenario: execute_order traced
- **WHEN** `OrderManager::execute_order()` is called
- **THEN** a tracing span SHALL be active with fields `symbol`, `side`, `order_type`
- **THEN** `chrono::Utc::now()` 时间戳 SHALL be recorded at span creation

#### Scenario: gRPC handler traced
- **WHEN** a gRPC handler processes a request
- **THEN** the tonic interceptor SHALL inject a top-level span with `grpc.method` field

### Requirement: Tonic interceptor
The system SHALL use a tonic Tower layer to inject metrics and tracing into the gRPC request pipeline.

#### Scenario: Interceptor wraps each request
- **WHEN** a gRPC request arrives
- **THEN** the interceptor SHALL create a tracing span
- **THEN** the interceptor SHALL track request count and latency
- **THEN** the interceptor SHALL let the request pass through to the handler
