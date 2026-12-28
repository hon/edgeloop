# PaperBroker — 模拟交易所实现

> 内存撮合的模拟 Broker Adapter，用于模拟盘、回测验证和策略调试。

## Purpose

PaperBroker 模拟交易所的 BrokerGateway 实现、T+1 结算与工厂注册。

## Requirements

### Requirement: PaperBroker implements BrokerGateway trait

PaperBroker SHALL implement `super::BrokerGateway` trait, providing all 10 methods: `exchange()`, `market_type()`, `capabilities()`, `connect()`, `create_order()`, `cancel_order()`, `get_order()`, `get_orders()`, `get_positions()`, `get_account()`.

#### Scenario: Crypto market order fills immediately
- **WHEN** PaperBroker is configured with `MarketType::Crypto`
- **WHEN** `create_order()` is called with `OrderType::Market` and valid parameters
- **THEN** PaperBroker SHALL return `OrderStatus::Filled` with `filled_qty == params.quantity` and a simulated `avg_price`

#### Scenario: Cancel a known order
- **WHEN** `cancel_order()` is called with an `exchange_order_id` that exists in PaperBroker's order book
- **THEN** PaperBroker SHALL return `Ok(())`

#### Scenario: Cancel an unknown order
- **WHEN** `cancel_order()` is called with a non-existent `exchange_order_id`
- **THEN** PaperBroker SHALL return `Err(Error::Broker(...))`

#### Scenario: Get order by exchange_order_id
- **WHEN** `get_order()` is called with a known `exchange_order_id`
- **THEN** PaperBroker SHALL return the `OrderStatus` of that order

#### Scenario: Get order — not found
- **WHEN** `get_order()` is called with an unknown `exchange_order_id`
- **THEN** PaperBroker SHALL return `Err(Error::Broker(...))`

#### Scenario: Batch get orders
- **WHEN** `get_orders()` is called with a list of `exchange_order_id`s
- **THEN** PaperBroker SHALL return a `Vec<OrderStatus>` with matching orders in the same order; unknown IDs SHALL be excluded

#### Scenario: Get positions
- **WHEN** `get_positions()` is called with a list of symbols
- **THEN** PaperBroker SHALL return `Vec<Position>` with positions that have been created via `create_order()`

#### Scenario: Get account info
- **WHEN** `get_account()` is called
- **THEN** PaperBroker SHALL return `AccountInfo` with the simulated account's equity, cash, and margin

### Requirement: PaperBroker simulates A-Stock T+1 settlement

When PaperBroker's `market_type()` is `MarketType::AStock`, it SHALL enforce T+1 rule: a buy order's position cannot be sold on the same calendar date.

#### Scenario: A-Stock sell on same day is rejected
- **WHEN** PaperBroker is configured with `MarketType::AStock`
- **WHEN** `create_order()` is called with `OrderSide::Sell` for a symbol bought on the same day
- **THEN** PaperBroker SHALL return `Err(Error::Broker("T+1 restriction"))`

#### Scenario: A-Stock sell on next day succeeds
- **WHEN** PaperBroker is configured with `MarketType::AStock`
- **WHEN** `create_order()` is called with `OrderSide::Sell` for a symbol bought on a previous calendar date
- **THEN** PaperBroker SHALL return `OrderStatus::Filled`

### Requirement: PaperBroker factory registration

PaperBroker SHALL expose a factory function compatible with `BrokerRegistry::register()` signature: `Fn(&serde_json::Value) -> Box<dyn BrokerGateway> + Send + 'static`.

#### Scenario: Factory creates PaperBroker instance
- **WHEN** the factory function is called with a JSON config containing `market_type`
- **THEN** it SHALL return a `Box<dyn BrokerGateway>` that is a fully initialized `PaperBroker`

#### Scenario: Factory config parsing
- **WHEN** the JSON config contains `{"market_type": "crypto", "initial_equity": "100000"}`
- **THEN** the created PaperBroker SHALL have `market_type() == MarketType::Crypto` and account equity of 100000

### Requirement: PaperBroker capabilities declaration

PaperBroker's `capabilities()` SHALL accurately reflect its supported order types and features.

#### Scenario: Reports supported market types
- **WHEN** `capabilities()` is called
- **THEN** returned `BrokerCapabilities` SHALL have `exchange == "PaperBroker"`, `supports_cancel == true`, `supports_batch_query == true`, `supports_websocket_update == false`
- **THEN** `supported_order_types` SHALL contain `OrderType::Market`

### Requirement: PaperBroker connect is no-op

Since PaperBroker is in-memory, `connect()` SHALL not perform any network operations.

#### Scenario: Connect always succeeds
- **WHEN** `connect()` is called with any `ConnectConfig`
- **THEN** PaperBroker SHALL return `Ok(())`
