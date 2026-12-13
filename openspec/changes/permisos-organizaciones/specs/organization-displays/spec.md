# Spec Delta

## Purpose

Permite que cada organización cree, configure y ordene sus propios displays sin afectar a los de otras organizaciones.

## ADDED Requirements

### Requirement: Organization owns its displays
The system SHALL assign every display to exactly one organization, and SHALL create new displays under the organization context of the request.

#### Scenario: Admin creates a display
- **WHEN** an admin of organization A creates a display with `X-Organization-Id` of A
- **THEN** the display is stored as owned by A

#### Scenario: Display listing is scoped
- **WHEN** a viewer of organization A lists displays
- **THEN** the response contains only displays owned by A

### Requirement: Editors organize display configuration
The system SHALL let editors, admins and owners change a display's configuration, including its style, the order of its trains and the visible information, and SHALL save each change for that display only.

#### Scenario: Editor reorders trains on a display
- **WHEN** an editor of organization A changes the order of trains on a display of A
- **THEN** the system stores the new order and the display of another organization is unchanged

#### Scenario: Editor changes display style
- **WHEN** an editor of organization A changes the style of a display of A
- **THEN** the system stores the style and the new configuration is returned on the next read

### Requirement: Configuration changes are broadcast to displays
The system SHALL notify connected displays of the affected station when a display configuration or its assigned trains change.

#### Scenario: Change reaches the physical display
- **WHEN** an editor of organization A changes a display of A
- **THEN** the system broadcasts an update message for that station

### Requirement: Deleting a display requires admin role
The system SHALL allow only admins and owners to delete a display, and SHALL unassign its trains without deleting them.

#### Scenario: Editor tries to delete a display
- **WHEN** an editor of organization A deletes a display of A
- **THEN** the system responds 403 and the display remains

#### Scenario: Admin deletes a display
- **WHEN** an admin of organization A deletes a display of A
- **THEN** the system removes the display and its trains remain owned by A without a display

### Requirement: Displays have a public UUID
The system SHALL give every display a UUID v4 identifier and SHALL accept that identifier in display routes. The numeric identifier MUST NOT be the only way to address a display from outside the organization.

#### Scenario: New display receives a UUID
- **WHEN** an admin of organization A creates a display
- **THEN** the response includes a UUID v4 that is unique across all organizations

#### Scenario: Public board addressed by UUID
- **WHEN** a physical display requests its board by UUID without credentials
- **THEN** the system returns that display's board
