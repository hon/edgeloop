## ADDED Requirements

### Requirement: Trading 聚合服务提供策略 CRUD API

The system SHALL provide a trading aggregation Fastify service that exposes RESTful API endpoints for strategy CRUD operations against a PostgreSQL `strategies` table.

- `GET /api/strategies` SHALL return all strategies ordered by `created_at DESC`
- `POST /api/strategies` SHALL create a new strategy with required `name`, optional `detail_description` and `status`
- `GET /api/strategies/:id` SHALL return a single strategy by ID, or 404 if not found
- `PUT /api/strategies/:id` SHALL update strategy fields with partial merge semantics

#### Scenario: GET /api/strategies returns strategy list
- **WHEN** client sends `GET /api/strategies`
- **THEN** server returns 200 with a JSON array of strategy objects, ordered by created_at descending

#### Scenario: POST /api/strategies creates a new strategy
- **WHEN** client sends `POST /api/strategies` with `{"name": "测试策略"}`
- **THEN** server returns 201 with the created strategy object including `strategy_id` and timestamps

#### Scenario: POST /api/strategies rejects empty name
- **WHEN** client sends `POST /api/strategies` with `{"name": ""}`
- **THEN** server returns 400 with error message

#### Scenario: GET /api/strategies/:id returns 404 for missing strategy
- **WHEN** client sends `GET /api/strategies/nonexistent`
- **THEN** server returns 404 with error message

### Requirement: Trading 聚合服务提供盘前检查 API

The system SHALL expose RESTful API endpoints for pretrade check template and check record CRUD operations against PostgreSQL `pretrade_templates` and `pretrade_checks` tables.

- Templates support full CRUD: list, create, read, update, delete
- Check records support CRUD: list, create, read, update
- Deleting a template SHALL cascade-delete its associated check records
- The service SHALL auto-create tables on first startup (CREATE TABLE IF NOT EXISTS)
- `pretrade_templates.suggestions` column SHALL be renamed to `status` via migration block at startup
- Checks list API SHALL return `instrument_name` (from LEFT JOIN instruments) and `template_name` (from LEFT JOIN pretrade_templates)
- Create/Update check record SHALL RETURNING with subqueries for `template_name` and `instrument_name`

#### Scenario: POST /api/pretrade/templates creates template
- **WHEN** client sends `POST /api/pretrade/templates` with `{"name": "开盘检查"}`
- **THEN** server returns 201 with template object

#### Scenario: DELETE /api/pretrade/templates/:id cascades to checks
- **WHEN** client sends `DELETE /api/pretrade/templates/:id`
- **THEN** server deletes the template AND all associated check records, returns 204

#### Scenario: GET /api/pretrade/checks returns instrument_name and template_name
- **WHEN** client sends `GET /api/pretrade/checks`
- **THEN** server returns 200 with checks array
- **AND** each check object SHALL include `instrument_name` (from instruments JOIN) and `template_name` (from pretrade_templates JOIN)
- **AND** if no matching instrument or template, the name fields SHALL be null

#### Scenario: POST /api/pretrade/checks returns template_name and instrument_name
- **WHEN** client sends `POST /api/pretrade/checks`
- **THEN** server returns 201 with the created check record
- **AND** response SHALL include `template_name` and `instrument_name` via RETURNING subqueries

#### Scenario: PUT /api/pretrade/checks/:id returns template_name and instrument_name
- **WHEN** client sends `PUT /api/pretrade/checks/:id`
- **THEN** server returns the updated check record
- **AND** response SHALL include `template_name` and `instrument_name` via RETURNING subqueries

#### Scenario: GET /api/pretrade/checks/:id returns instrument_name and template_name
- **WHEN** client sends `GET /api/pretrade/checks/:id`
- **THEN** server returns the check record
- **AND** response SHALL include `instrument_name` and `template_name`

### Requirement: Trading 服务提供健康检查端点

The system SHALL expose a `GET /health` endpoint returning service status.

#### Scenario: Health check returns ok
- **WHEN** client sends `GET /health`
- **THEN** server returns 200 with `{"status": "ok", "timestamp": <number>}`

### Requirement: Trading 服务是共享服务层的聚合服务

The trading service SHALL be a single Fastify process (port 3003 by default) that aggregates multiple lightweight route modules. It SHALL NOT be split into separate services per module (anti-nanoservice rule per architecture-overview.md §2.2).

- Required environment variables: `DATABASE_URL`, `DEFAULT_USER_ID`
- Optional environment variable: `TRADING_PORT` (default 3003)

#### Scenario: Service starts with DATABASE_URL
- **WHEN** service starts with `DATABASE_URL` and `DEFAULT_USER_ID` set
- **THEN** it binds to configured port and registers all route modules

#### Scenario: Service exits without DATABASE_URL
- **WHEN** service starts without `DATABASE_URL`
- **THEN** it logs error and exits with code 1
