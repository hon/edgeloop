# data-storage--sync-engine--pg-schema-verify

## Purpose
定义 PostgreSQL + TimescaleDB 的测试环境配置、Schema 验证脚本和数据校验规则，确保迁移前后的数据一致性和 Schema 正确性。
## Requirements
### Requirement: Docker-based PG test environment
The system SHALL provide a Docker Compose configuration that starts a PostgreSQL 17 + TimescaleDB instance with health check, accessible at `localhost:5432`.

#### Scenario: Docker environment starts successfully
- **WHEN** developer runs `docker compose up -d`
- **THEN** PG container is healthy within 30 seconds
- **THEN** `pg_isready -U ta -d edgeloop` returns success

#### Scenario: Migration SQL executes without errors
- **WHEN** `001-init.sql` is executed against the PG instance
- **THEN** all 7 tables are created successfully
- **THEN** `kline_crypto`, `kline_a`, `adjust_factor_a`, `pytdx_financial`, `pytdx_xdxr` are registered as TimescaleDB hypertables

### Requirement: BIGINT range query performance comparison
The system SHALL compare the performance of `WHERE timestamp_start BETWEEN ? AND ?` on `kline_crypto` between DuckDB and PG, using at least 100,000 test rows.

#### Scenario: Range query on 100k+ rows
- **WHEN** the same dataset of 100,000+ kline_crypto rows is inserted into both DuckDB and PG
- **THEN** a `BETWEEN` range query executes on both systems
- **THEN** PG query time SHALL NOT exceed 3x DuckDB query time (放宽至 3x 以容纳冷启动）

#### Scenario: Range query with Hypertable chunk pruning
- **WHEN** range query spans fewer than 3 time chunks
- **THEN** PG query SHALL only scan relevant chunks per EXPLAIN ANALYZE output

### Requirement: DECIMAL vs DOUBLE aggregation precision
The system SHALL compare `SUM(volume)` and `AVG(close)` aggregation results between DuckDB DOUBLE and PG DOUBLE PRECISION / DECIMAL types.

#### Scenario: SUM precision within tolerance
- **WHEN** `SUM(volume)` is computed on identical input data on both DuckDB and PG
- **THEN** the relative error SHALL be ≤ 0.01%

#### Scenario: AVG precision within tolerance
- **WHEN** `AVG(close)` is computed on identical input data on both DuckDB and PG
- **THEN** the relative error SHALL be ≤ 0.01%

### Requirement: PG case sensitivity verification
The system SHALL verify that PG handles mixed-case and quoted identifiers correctly for columns `"interval"`, `data_source`, `instrument_id`, `timestamp_start`, `date_closed`, `ex_date`, `report_date`.

#### Scenario: Double-quoted identifier correctness
- **WHEN** query references `"interval"` with double quotes
- **THEN** PG SHALL resolve the column correctly (not fail with "column does not exist")

#### Scenario: Unquoted identifier case folding
- **WHEN** query references `data_source` without quotes
- **THEN** PG SHALL fold it to lowercase and resolve correctly

### Requirement: TIMESTAMPTZ conversion benchmark
The system SHALL measure the performance overhead of `to_timestamp(timestamp_start / 1000)` conversion from BIGINT (Unix ms) to TIMESTAMPTZ.

#### Scenario: Conversion on 100k rows
- **WHEN** `to_timestamp(timestamp_start / 1000)` is applied to 100,000 rows
- **THEN** the conversion overhead SHALL be measured and reported in milliseconds
- **THEN** the result SHALL indicate whether using a generated TIMESTAMPTZ column is advisable

### Requirement: DuckDB kline_a OHLC type confirmation
The system SHALL read the DuckDB schema of `kline_a` and confirm the actual storage type of `open`, `high`, `low`, `close` columns.

#### Scenario: OHLC type is confirmed
- **WHEN** DuckDB schema is queried for `kline_a` column types
- **THEN** the exact types (DOUBLE or DECIMAL) SHALL be reported
- **THEN** the report SHALL indicate whether PG `DECIMAL(20,4)` matches or differs

### Requirement: Unified verification report
The system SHALL produce a verification report in both Markdown and JSON formats summarizing all Phase 0 results.

#### Scenario: Report file generation
- **WHEN** verification script completes all checks
- **THEN** `phase0-report.md` SHALL be written with human-readable results
- **THEN** `phase0-report.json` SHALL be written with machine-readable results
- **THEN** the report SHALL include a PASS/FAIL summary for each check

### Requirement: Test data generation
The system SHALL generate synthetic test data for kline_crypto and kline_a tables with configurable row counts.

#### Scenario: Generate 100k rows for kline_crypto
- **WHEN** data generator is invoked with `--rows 100000 --table kline_crypto`
- **THEN** 100,000 valid CryptoKlineRow records SHALL be generated
- **THEN** timestamps SHALL be monotonically increasing with realistic intervals
- **THEN** OHLCV values SHALL follow realistic price distributions

