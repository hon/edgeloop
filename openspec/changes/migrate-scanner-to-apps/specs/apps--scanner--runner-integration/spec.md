## ADDED Requirements

### Requirement: Scanner uses Runner oneShot for scanning
Scanner SHALL construct a `OneShotRequest` and call Strategy Runner's `POST /api/one-shot` endpoint to execute scans, instead of executing rules locally.

#### Scenario: One-shot scan via Runner
- **WHEN** Scanner receives `POST /scan` with symbols, interval, time range, and rule configs
- **THEN** Scanner SHALL transform the request into a `OneShotRequest` with matching `ruleIds`, `symbols`, `interval`, `from`, `to`, and `params`
- **THEN** Scanner SHALL POST the `OneShotRequest` to Runner's `/api/one-shot`
- **THEN** Scanner SHALL map Runner's `OneShotResult.matched` to Scanner's `ScanResponse.matched`

#### Scenario: Runner unavailable returns 503
- **WHEN** Runner's `/api/one-shot` endpoint is unreachable or returns an error
- **THEN** Scanner SHALL return HTTP 503 with error message "Scanning service temporarily unavailable"

### Requirement: Scanner proxies rule metadata from Runner
Scanner's `GET /api/rules` endpoint SHALL return rule metadata sourced from Strategy Runner's rule registry, not from a local registry.

#### Scenario: Rules list proxied from Runner
- **WHEN** Scanner receives `GET /api/rules`
- **THEN** Scanner SHALL forward the request to Runner's rule metadata endpoint
- **THEN** Scanner SHALL return the rule metadata (id, name, description) as received from Runner
