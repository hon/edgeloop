## MODIFIED Requirements

### Requirement: Trading 聚合服务提供盘前检查 API

The system SHALL expose RESTful API endpoints for pretrade check template and check record CRUD operations against PostgreSQL `pretrade_templates` and `pretrade_checks` tables.

- Templates support full CRUD: list, create, read, update, delete
- Check records support CRUD: list, create, read, update
- Deleting a template SHALL cascade-delete its associated check records
- The service SHALL auto-create tables on first startup (CREATE TABLE IF NOT EXISTS)
- Check records SHALL use the new schema with `template`/`answers`/`instrument_id` fields
- Check records SHALL NOT use `template_name` or `strategy_name` as separate columns

#### Scenario: POST /api/pretrade/templates creates template
- **WHEN** client sends `POST /api/pretrade/templates` with `{"name": "开盘检查"}`
- **THEN** server returns 201 with template object

#### Scenario: DELETE /api/pretrade/templates/:id cascades to checks
- **WHEN** client sends `DELETE /api/pretrade/templates/:id`
- **THEN** server deletes the template AND all associated check records, returns 204

#### Scenario: POST /api/pretrade/checks with new schema
- **WHEN** client sends `POST /api/pretrade/checks` with `template_id`, `instrument_id`, `template`, `answers`
- **THEN** server returns 201 with the created check record

#### Scenario: GET /api/pretrade/checks returns new field structure
- **WHEN** client sends `GET /api/pretrade/checks`
- **THEN** server returns records with `template`, `answers`, `instrument_id` (not `template_name`/`strategy_name`)
