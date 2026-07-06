## ADDED Requirements

### Requirement: Strategy has a user owner

The `strategies` table SHALL have a `user_id` column of type `UUID` that references the `users(id)` table.

#### Scenario: New strategy has user_id
- **WHEN** a new strategy is created
- **THEN** it SHALL have a valid `user_id` referencing an existing `users` row

#### Scenario: Strategy queryable by user
- **WHEN** querying strategies by `user_id`
- **THEN** only strategies owned by that user SHALL be returned

#### Scenario: User_id column type matches users table
- **WHEN** comparing `strategies.user_id` type with `users.id` type
- **THEN** both SHALL be `UUID` type

## MODIFIED Requirements

### Requirement: Schema centralization covers strategies.user_id

The `STRATEGIES_COLUMNS` constant and `StrategyRow` interface SHALL include the `user_id` field.

#### Scenario: STRATEGIES_COLUMNS includes user_id
- **WHEN** reading `STRATEGIES_COLUMNS`
- **THEN** it SHALL contain `'user_id'`

#### Scenario: StrategyRow has userId field
- **WHEN** reading `StrategyRow` interface
- **THEN** it SHALL have a `userId` field of type `string`
