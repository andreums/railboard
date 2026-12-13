# Spec Delta

## Purpose

Permite que el administrador de plataforma cree y gestione organizaciones como ámbito aislado de trenes, displays y miembros.

## ADDED Requirements

### Requirement: Platform admin manages organizations
The system SHALL allow only platform administrators to create, rename, and delete organizations. Each organization MUST have a unique name of 3 to 80 characters.

#### Scenario: Platform admin creates an organization
- **WHEN** a platform administrator creates an organization named "Renfe Cercanías"
- **THEN** the system stores it and returns it with an identifier

#### Scenario: Duplicate name rejected
- **WHEN** a platform administrator creates an organization whose name already exists, ignoring case
- **THEN** the system responds 409 and stores nothing

#### Scenario: Non-platform user cannot create organizations
- **WHEN** a user who is not a platform administrator attempts to create an organization
- **THEN** the system responds 403 and stores nothing

### Requirement: Deleting an organization removes its scoped data
The system SHALL delete an organization together with its memberships, trains and displays when a platform administrator deletes it. The system MUST require explicit confirmation by sending the organization name in the request.

#### Scenario: Deletion with correct confirmation
- **WHEN** a platform administrator deletes an organization and sends its exact name as confirmation
- **THEN** the system removes the organization and all data it owned

#### Scenario: Deletion without confirmation
- **WHEN** a platform administrator deletes an organization without the exact name
- **THEN** the system responds 400 and removes nothing

### Requirement: Default organization for existing data
The system SHALL keep one default organization that owns all trains and displays that existed before this change.

#### Scenario: Migration assigns existing data
- **WHEN** the migration runs on a database that has trains and displays
- **THEN** every train and display is assigned to the default organization and none is left without an owner
