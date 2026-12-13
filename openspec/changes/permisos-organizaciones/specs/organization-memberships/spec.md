# Spec Delta

## Purpose

Define quién puede entrar en cada organización y qué puede hacer según su rol, para que el acceso a datos dependa de la membresía y no de un rol global.

## ADDED Requirements

### Requirement: Users belong to organizations with a role
The system SHALL assign each membership exactly one role from `owner`, `admin`, `editor`, or `viewer`. A user MAY belong to several organizations with a different role in each.

#### Scenario: User with memberships in two organizations
- **WHEN** a user is `editor` in organization A and `viewer` in organization B
- **THEN** the system allows editing in A and only reading in B

#### Scenario: Invalid role rejected
- **WHEN** a membership is created with a role outside the four allowed values
- **THEN** the system responds 400 and stores nothing

### Requirement: Organization context is required for scoped data
The system SHALL require the header `X-Organization-Id` on every panel request that reads or writes trains or displays, and SHALL verify an active membership for that organization before any other check.

#### Scenario: Request without organization header
- **WHEN** an authenticated user requests a train or display endpoint without `X-Organization-Id`
- **THEN** the system responds 400

#### Scenario: Request for an organization the user does not belong to
- **WHEN** an authenticated user sends a valid `X-Organization-Id` of an organization where they have no membership
- **THEN** the system responds 403 and returns no data from that organization

#### Scenario: Revoked membership
- **WHEN** a membership is removed and the user sends a request for that organization within the credential cache window
- **THEN** the system responds 403 because the cache is cleared on membership change

### Requirement: Role permissions
The system SHALL enforce the permission matrix below for each membership role:
- `viewer` reads trains and displays only.
- `editor` also creates, edits and deletes trains, and configures displays and assigns trains to them.
- `admin` also creates and deletes displays and manages members except owners.
- `owner` also manages organization settings and can change any member's role.

#### Scenario: Viewer tries to edit a train
- **WHEN** a viewer of organization A sends a train update to organization A
- **THEN** the system responds 403 and the train is unchanged

#### Scenario: Editor tries to create a display
- **WHEN** an editor of organization A sends a request to create a display in A
- **THEN** the system responds 403

#### Scenario: Admin tries to change an owner
- **WHEN** an admin of organization A attempts to change the role of an owner of A
- **THEN** the system responds 403

### Requirement: Organization keeps at least one owner
The system SHALL refuse any change that would leave an organization without an active owner.

#### Scenario: Last owner demoted
- **WHEN** the only owner of an organization is changed to `admin`
- **THEN** the system responds 409 and keeps the role unchanged

#### Scenario: Owner removes themselves while another owner exists
- **WHEN** one of two owners removes their own membership
- **THEN** the system removes the membership and the organization keeps one owner

### Requirement: Platform administrators act without membership only for platform tasks
The system SHALL let platform administrators manage organizations and the shared catalog without a membership, and SHALL NOT let them edit an organization's trains or displays unless they hold a membership with an editing role there.

#### Scenario: Platform admin without membership edits a train
- **WHEN** a platform administrator who is not a member of organization A updates a train in A
- **THEN** the system responds 403

#### Scenario: Platform admin edits the shared catalog
- **WHEN** a platform administrator updates an operator in the shared catalog
- **THEN** the system applies the change to the shared catalog
