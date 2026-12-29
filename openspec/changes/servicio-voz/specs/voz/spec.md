## ADDED Requirements

### Requirement: Síntesis sin conexión
El sistema SHALL generar la voz sin llamar a servicios externos durante la ejecución.

#### Scenario: Aviso en una pantalla
- **WHEN** una pantalla con voz del servidor anuncia un tren
- **THEN** recibe un WAV generado por `railboard-voice`

#### Scenario: Servicio no disponible
- **WHEN** el audio no se puede obtener
- **THEN** la pantalla lo dice con la voz del navegador

### Requirement: Audio identificado como sintético
Todo audio generado SHALL llevar en sus metadatos que es voz sintética.

#### Scenario: Archivo descargado
- **WHEN** se descarga un audio
- **THEN** el WAV contiene el comentario de voz sintética

### Requirement: Consentimiento para voces de personas
Un perfil con voz propia o autorizada MUST tener consentimiento expreso registrado.

#### Scenario: Sin consentimiento
- **WHEN** se guarda un perfil de voz propia sin consentimiento
- **THEN** se rechaza

### Requirement: Voces clonadas
El sistema SHALL crear una voz a partir de una muestra solo con consentimiento, guardar únicamente el timbre y no ofrecerla a las rutas públicas salvo que se permita expresamente.

#### Scenario: Voz privada
- **WHEN** se pide `/admin/tts/speak` con una voz clonada no permitida en pantallas
- **THEN** responde 404

#### Scenario: Otra organización
- **WHEN** una organización pide una voz clonada por otra
- **THEN** no la ve ni puede generar audio con ella en Voice Studio

### Requirement: Permisos
Cambiar perfiles o vaciar la caché SHALL requerir administrador de plataforma; generar anuncios, rol de editor.

#### Scenario: Editor
- **WHEN** un editor intenta crear un perfil
- **THEN** recibe 403

### Requirement: Idioma de la voz
El sistema SHALL rechazar un texto en un idioma que la voz elegida no habla.

#### Scenario: Voz castellana en inglés
- **WHEN** se pide un anuncio en inglés con una voz es_ES
- **THEN** responde 400
