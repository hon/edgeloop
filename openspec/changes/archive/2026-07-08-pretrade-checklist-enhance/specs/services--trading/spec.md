## MODIFIED Requirements

### Requirement: Trading 聚合服务提供盘前检查 API

The system SHALL expose RESTful API endpoints for pretrade check template and check record CRUD operations against PostgreSQL `pretrade_templates` and `pretrade_checks` tables.

- Templates support full CRUD: list, create, read, update, delete
- Check records support CRUD: list, create, read, update
- Deleting a template SHALL cascade-delete its associated check records
- The service SHALL auto-create tables on first startup (CREATE TABLE IF NOT EXISTS)
- `pretrade_templates` SHALL have a `suggestions JSONB NOT NULL DEFAULT '[]'` column
- Template `items` field SHALL support extended `CheckItem` structure with `options[]`, `category`, `required` (backward compatible with legacy flat items)

#### Scenario: POST /api/pretrade/templates creates template

- **WHEN** client sends `POST /api/pretrade/templates` with `{"name": "开盘检查"}`
- **THEN** server returns 201 with template object

#### Scenario: DELETE /api/pretrade/templates/:id cascades to checks

- **WHEN** client sends `DELETE /api/pretrade/templates/:id`
- **THEN** server deletes the template AND all associated check records, returns 204

#### Scenario: Template items 支持 options 结构

- **WHEN** client sends `PUT /api/pretrade/templates/:id` with items containing `options`
- **THEN** server stores them in `items` JSONB and returns them unchanged on read

#### Scenario: Legacy items 向后兼容

- **WHEN** server reads a template with legacy items (no `options`, `category` fields)
- **THEN** it SHALL return them as-is without data loss
