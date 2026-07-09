## MODIFIED Requirements

### Requirement: Trading 聚合服务提供盘前检查 API

The system SHALL expose RESTful API endpoints for pretrade check template and check record CRUD operations against PostgreSQL `pretrade_templates` and `pretrade_checks` tables.

- Templates support full CRUD: list, create, read, update, delete
- Check records support CRUD: list, create, read, update
- Deleting a template SHALL cascade-delete its associated check records
- The service SHALL auto-create tables on first startup (CREATE TABLE IF NOT EXISTS)
- **pretrade_templates.suggestions** column SHALL be renamed to **status** via migration block at startup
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

## REMOVED Requirements

### Requirement: pretrade_templates.suggestions field

**Reason**: Column renamed to `status` for semantic clarity.

**Migration**: Database migration block in server startup renames `suggestions` → `status` if column exists. All code references updated from `suggestions` to `status`.
