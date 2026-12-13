# Spec Delta

## Purpose

Asegura que cada tren pertenece a una única organización y que solo puede asignarse a displays de esa misma organización.

## ADDED Requirements

### Requirement: Every train belongs to one organization
The system SHALL store an owning organization on every train, and SHALL set it from the organization context of the creating request.

#### Scenario: Editor creates a train
- **WHEN** an editor of organization A creates a train with `X-Organization-Id` of A
- **THEN** the system stores the train with organization A as owner

#### Scenario: Train not visible to other organizations
- **WHEN** a member of organization B lists trains with its own organization context
- **THEN** the response contains no train owned by organization A

### Requirement: Trains are listed only within the active organization
The system SHALL return only the trains of the organization given in `X-Organization-Id` from the panel train endpoints.

#### Scenario: Listing trains
- **WHEN** a viewer of organization A lists trains
- **THEN** the response contains only trains owned by A

### Requirement: Train assignment stays within one organization
The system SHALL reject assigning a train to a display of a different organization with status 422 and SHALL keep the previous assignment.

#### Scenario: Cross-organization assignment rejected
- **WHEN** an editor of organization A assigns a train of A to a display of organization B
- **THEN** the system responds 422 and the train keeps its previous display

#### Scenario: Same-organization assignment accepted
- **WHEN** an editor of organization A assigns a train of A to a display of A
- **THEN** the system stores the assignment

### Requirement: Public board is unaffected by organization scope
The system SHALL keep the public board endpoints and WebSocket updates readable without credentials, showing the trains currently assigned to the display.

#### Scenario: Physical display reads its board without credentials
- **WHEN** a display requests the public board of a station without credentials
- **THEN** the system returns the trains assigned to that station
