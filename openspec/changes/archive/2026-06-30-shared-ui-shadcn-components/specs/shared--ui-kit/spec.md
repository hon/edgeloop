## ADDED Requirements

### Requirement: Button component

The system SHALL provide a `Button` component with variant and size variants, implemented using shadcn/ui patterns (cva + cn). The component SHALL be exported from `@hon/edgeloop/shared-ui`.

Supported variants: `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`.
Supported sizes: `default`, `xs`, `sm`, `lg`, `icon`, `icon-xs`, `icon-sm`, `icon-lg`.
The component SHALL support `asChild` prop via Radix Slot for polymorphic usage.

#### Scenario: Button renders with default variant
- **WHEN** a `<Button>Click me</Button>` is rendered
- **THEN** it SHALL display a button element with `bg-primary` and `text-primary-foreground` classes

#### Scenario: Button supports size variants
- **WHEN** a `<Button size="sm">Small</Button>` is rendered
- **THEN** it SHALL have the `h-8` class for compact sizing

### Requirement: Card component

The system SHALL provide a `Card` component with `Card.Header`, `Card.Content`, `Card.Footer`, `Card.Title`, and `Card.Description` sub-components, exported from `@hon/edgeloop/shared-ui`.

#### Scenario: Card renders with header and content
- **WHEN** a `<Card><Card.Header><Card.Title>Title</Card.Title></Card.Header><Card.Content>Body</Card.Content></Card>` is rendered
- **THEN** it SHALL render the title and body with proper card styling

### Requirement: Dialog component

The system SHALL provide a `Dialog` component using Radix UI `DialogPrimitive`, with `Dialog.Content`, `Dialog.Header`, `Dialog.Footer`, `Dialog.Title`, `Dialog.Description`, `Dialog.Close` sub-components, exported from `@hon/edgeloop/shared-ui`.

#### Scenario: Dialog renders trigger and content
- **WHEN** a `<Dialog><Dialog.Trigger>Open</Dialog.Trigger><Dialog.Content>Content</Dialog.Content></Dialog>` is rendered
- **THEN** the content SHALL be hidden until the trigger is clicked

### Requirement: Input component

The system SHALL provide an `Input` component with support for file and default text input types, exported from `@hon/edgeloop/shared-ui`.

#### Scenario: Input renders with label
- **WHEN** an `<Input type="text" placeholder="Enter name" />` is rendered
- **THEN** it SHALL display a styled text input field

### Requirement: Select component

The system SHALL provide a `Select` component using Radix UI `SelectPrimitive`, with `Select.Trigger`, `Select.Content`, `Select.Item`, `Select.Value`, `Select.Group`, `Select.Label` sub-components, exported from `@hon/edgeloop/shared-ui`.

#### Scenario: Select renders with options
- **WHEN** a `<Select><Select.Trigger><Select.Value placeholder="Pick" /></Select.Trigger><Select.Content><Select.Item value="a">A</Select.Item></Select.Content></Select>` is rendered
- **THEN** it SHALL display a styled select dropdown

### Requirement: Table component

The system SHALL provide a `Table` component with `Table.Header`, `Table.Body`, `Table.Row`, `Table.Head`, `Table.Cell`, `Table.Caption` sub-components, exported from `@hon/edgeloop/shared-ui`.

#### Scenario: Table renders with header and rows
- **WHEN** a `<Table><Table.Header><Table.Row><Table.Head>Name</Table.Head></Table.Row></Table.Header><Table.Body><Table.Row><Table.Cell>Alice</Table.Cell></Table.Row></Table.Body></Table>` is rendered
- **THEN** it SHALL render a styled HTML table

### Requirement: Tabs component

The system SHALL provide a `Tabs` component using Radix UI `TabsPrimitive`, with `Tabs.List`, `Tabs.Trigger`, `Tabs.Content` sub-components, exported from `@hon/edgeloop/shared-ui`.

#### Scenario: Tabs render with content switching
- **WHEN** a `<Tabs defaultValue="a"><Tabs.List><Tabs.Trigger value="a">Tab A</Tabs.Trigger></Tabs.List><Tabs.Content value="a">Content A</Tabs.Content></Tabs>` is rendered
- **THEN** it SHALL show Content A by default

### Requirement: Badge component

The system SHALL provide a `Badge` component with `default`, `secondary`, `destructive`, `outline` variants, exported from `@hon/edgeloop/shared-ui`.

#### Scenario: Badge renders with default variant
- **WHEN** a `<Badge>New</Badge>` is rendered
- **THEN** it SHALL display a styled badge element

### Requirement: cn utility function

The system SHALL export a `cn()` utility function that merges Tailwind CSS class names with conflict resolution (via clsx + tailwind-merge), exported from `@hon/edgeloop/shared-ui`.

#### Scenario: cn merges classes without conflicts
- **WHEN** `cn('px-4 py-2', 'px-6')` is called
- **THEN** the result SHALL be `'py-2 px-6'` (later classes override earlier ones for the same property)

### Requirement: Dependency installation

The system SHALL ensure that all apps consuming shared-ui components have the necessary peer dependencies installed: `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, and `radix-ui`.

#### Scenario: Admin build succeeds after migration
- **WHEN** `pnpm --filter @hon/edgeloop/admin build` is run
- **THEN** the build SHALL complete with exit code 0

#### Scenario: crypto and a-shares have dependencies installed
- **WHEN** checking `package.json` of both crypto-ui and a-shares-ui
- **THEN** the required peer dependencies SHALL be present
