## MODIFIED Requirements

### Requirement: Scanner package location
Scanner package SHALL reside at `apps/scanner/` instead of `src/strategy-signal/scanner/`.

#### Scenario: Scanner started from apps layer
- **WHEN** PM2 or developer starts the scanner service
- **THEN** the entry point SHALL be `apps/scanner/server/index.ts`
- **THEN** the package SHALL be importable as `@hon/edgeloop/scanner`

### Requirement: Scanner no longer executes rules directly
Scanner SHALL NOT import or directly call `ScanRule.evaluate()`. All rule execution SHALL be delegated to Strategy Runner.

#### Scenario: Scanner scans without local rules
- **WHEN** Scanner processes a scan request
- **THEN** Scanner SHALL NOT import `server/rules/`
- **THEN** Scanner SHALL call Runner's one-shot API for rule evaluation

## REMOVED Requirements

### Requirement: Scanner hosts rule implementations
**Reason**: Rules are now maintained in `strategy-signal/strategy-runner/src/indicators/` and `rules/`. Scanner is a consumer, not a host.
**Migration**: Scanner's `server/rules/` directory is deleted. All rule files (`types.ts`, `index.ts`, `ta/`, `price-action/`) and their registry (`ruleRegistry`) are removed from scanner. Scanner uses Runner's `/api/one-shot` for rule execution and Runner's rule metadata endpoint for rule listing.
