# okx-broker Specification

## Purpose
TBD - created by archiving change okx-broker-adapter. Update Purpose after archive.
## Requirements
### Requirement: HMAC-SHA256 signature authentication

The OkxBroker SHALL generate OK-ACCESS-SIGN header as Base64(HMAC-SHA256(timestamp + method + path + body, secret_key)) per OKX API v5 specification.

#### Scenario: Sign GET request
- **WHEN** generating signature for GET `/api/v5/account/balance?ccy=BTC` with timestamp `2023-01-01T00:00:00.000Z`
- **THEN** the signature SHALL match `CryptoJS.enc.Base64.stringify(CryptoJS.HmacSHA256(timestamp + 'GET' + '/api/v5/account/balance?ccy=BTC', secret_key))`

#### Scenario: Sign POST request
- **WHEN** generating signature for POST `/api/v5/trade/order` with body `{"instId":"BTC-USDT"}`
- **THEN** the signature SHALL include the full body string in the pre-hash

### Requirement: Place order via OKX REST API

The `create_order()` SHALL POST to `/api/v5/trade/order` with OKX-compatible parameters and map the response to `OrderStatus`.

#### Scenario: Place market buy order
- **WHEN** `create_order()` is called with `OrderType::Market`, `OrderSide::Buy`, quantity `"100"`, symbol `"BTC-USDT-SWAP"`
- **THEN** the system SHALL POST to OKX with `{"instId":"BTC-USDT-SWAP","tdMode":"cross","side":"buy","ordType":"market","sz":"100"}`
- **AND** SHALL return `OrderStatus::Submitted` on OKX response `{"code":"0","data":[{"ordId":"123","state":"live"}]}`

#### Scenario: OKX error response
- **WHEN** OKX returns error `{"code":"51000","msg":"Insufficient margin"}`
- **THEN** the system SHALL return `Err(Error::Broker(...))` with the error message

### Requirement: Cancel order via OKX REST API

The `cancel_order()` SHALL POST to `/api/v5/trade/cancel-order`.

#### Scenario: Cancel existing order
- **WHEN** `cancel_order("123")` is called
- **THEN** the system SHALL POST to OKX with `{"instId":"BTC-USDT-SWAP","ordId":"123"}`
- **AND** return `Ok(())` on success response

### Requirement: Query order status

The `get_order()` SHALL GET `/api/v5/trade/order?instId=&ordId=`.

#### Scenario: Get filled order
- **WHEN** `get_order("123")` is called
- **THEN** the system SHALL query OKX and map `state: "filled"` to `OrderStatus::Filled`

### Requirement: Batch query orders (crash recovery)

The `get_orders()` SHALL GET `/api/v5/trade/orders-pending?instType=SWAP` for pending orders and verify each order by individual query.

#### Scenario: Get multiple orders
- **WHEN** `get_orders(&["123","456"])` is called
- **THEN** the system SHALL return a `Vec<OrderStatus>` with statuses for both orders

### Requirement: Query positions

The `get_positions()` SHALL GET `/api/v5/account/positions?instType=SWAP`.

#### Scenario: Get positions
- **WHEN** `get_positions(&["BTC-USDT-SWAP"])` is called
- **THEN** the system SHALL return `Vec<Position>` with current position data

### Requirement: Query account balance

The `get_account()` SHALL GET `/api/v5/account/balance`.

#### Scenario: Get account
- **WHEN** `get_account()` is called
- **THEN** the system SHALL return `AccountInfo` with total equity and cash balance

### Requirement: Credentials from environment variables

OkxBroker SHALL load API credentials from environment variables (`OKX_API_KEY`, `OKX_SECRET_KEY`, `OKX_PASSPHRASE`) via configuration.

#### Scenario: Missing credentials
- **WHEN** OkxBroker is initialized without API credentials
- **THEN** `connect()` SHALL return `Err` with missing credential error

### Requirement: Order type mapping

OkxBroker SHALL map between `OrderType` enum and OKX `ordType` strings.

#### Scenario: Market order mapping
- **WHEN** `OrderType::Market` is sent
- **THEN** the OKX request SHALL contain `"ordType":"market"`

#### Scenario: Limit order mapping
- **WHEN** `OrderType::Limit` is sent
- **THEN** the OKX request SHALL contain `"ordType":"limit"` and the `px` field

