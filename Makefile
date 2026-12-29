# RailBoard — instalación y despliegue por entorno.
#
#   make dev-install        prepara el entorno dev (dependencias + .env.dev)
#   make stg-install        prepara el entorno stg (dependencias + .env.stg)
#   make prod-install       prepara el entorno prod (dependencias + .env.prod)
#   make dev | stg | prod   despliega ese entorno (build + up)
#   make ENV=stg status     estado de un entorno concreto
#
# Cada entorno tiene su propio fichero .env.<entorno> (no versionado), su proyecto
# de Docker Compose (contenedores y volúmenes separados) y su puerto local.

SHELL := /bin/bash
ENV   ?= dev
ENVS  := dev stg prod
# Puerto local del frontend por entorno (solo loopback; el proxy inverso atiende Internet)
PORT_dev  := 127.0.0.1:8080
PORT_stg  := 127.0.0.1:8081
PORT_prod := 127.0.0.1:8082
TEMPLATE := .env.docker

ifeq ($(filter $(ENV),$(ENVS)),)
$(error ENV debe ser uno de: $(ENVS))
endif

ENV_FILE := .env.$(ENV)
PROJECT  := railboard-$(ENV)
COMPOSE  := docker compose -p $(PROJECT) --env-file $(ENV_FILE) -f docker-compose.yml

.DEFAULT_GOAL := help
.PHONY: voices dev-voices stg-voices prod-voices help install dev-install stg-install prod-install dev-up stg-up prod-up dev-down stg-down prod-down dev-restart stg-restart prod-restart dev-logs stg-logs prod-logs dev-ps stg-ps prod-ps dev-build stg-build prod-build dev-backup stg-backup prod-backup email-test dev-email-test stg-email-test prod-email-test check-tools env-file deps test build dev stg prod up down restart logs ps status backup

help: ## Muestra los comandos disponibles
	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-12s %s\n", $$1, $$2}'
	@echo ""
	@echo "Entorno por defecto: ENV=$(ENV) (dev | stg | prod)"

check-tools: ## Comprueba Node 20+, npm y Docker
	@command -v node >/dev/null || { echo "Falta node (se requiere 20+)"; exit 1; }
	@node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || { echo "Node 20+ requerido"; exit 1; }
	@command -v npm >/dev/null || { echo "Falta npm"; exit 1; }
	@command -v docker >/dev/null || { echo "Falta docker"; exit 1; }
	@docker compose version >/dev/null 2>&1 || { echo "Falta docker compose"; exit 1; }
	@echo "Herramientas OK"

env-file: ## Crea .env.<ENV> desde la plantilla si no existe
	@if [ -f $(ENV_FILE) ]; then \
		echo "$(ENV_FILE) ya existe; no se modifica"; \
	else \
		cp $(TEMPLATE) $(ENV_FILE); \
		sed -i.bak -e "s|^HOST_PORT=.*|HOST_PORT=$(PORT_$(ENV))|" $(ENV_FILE) && rm -f $(ENV_FILE).bak; \
		echo "Creado $(ENV_FILE). Rellena ADMIN_PASSWORD, CORS_ORIGIN, APP_PUBLIC_URL y SMTP antes de desplegar."; \
	fi

deps: ## Instala dependencias de backend y frontend (npm ci)
	cd backend && npm ci --no-audit --no-fund
	cd frontend && npm ci --no-audit --no-fund

install: check-tools deps env-file ## Instala todo y prepara .env.<ENV>
	@echo "Instalación lista para ENV=$(ENV)."

dev-install: ## Prepara el entorno dev (no despliega)
	@$(MAKE) --no-print-directory ENV=dev install

stg-install: ## Prepara el entorno stg (no despliega)
	@$(MAKE) --no-print-directory ENV=stg install

prod-install: ## Prepara el entorno prod (no despliega)
	@$(MAKE) --no-print-directory ENV=prod install

email-test: ## Envía un correo de prueba con la SMTP del entorno: make ENV=stg email-test TO=correo@dominio
	@[ -n "$(TO)" ] || { echo "Indica destinatario: make ENV=$(ENV) email-test TO=correo@dominio"; exit 1; }
	@[ -f $(ENV_FILE) ] || { echo "Falta $(ENV_FILE). Ejecuta make $(ENV)-install"; exit 1; }
	set -a; . ./$(ENV_FILE); set +a; cd backend && node src/scripts/test-mail.js "$(TO)"

dev-email-test: ## Prueba de correo en dev: make dev-email-test TO=correo@dominio
	@$(MAKE) --no-print-directory ENV=dev TO="$(TO)" email-test

stg-email-test: ## Prueba de correo en stg: make stg-email-test TO=correo@dominio
	@$(MAKE) --no-print-directory ENV=stg TO="$(TO)" email-test

prod-email-test: ## Prueba de correo en prod: make prod-email-test TO=correo@dominio
	@$(MAKE) --no-print-directory ENV=prod TO="$(TO)" email-test

# Atajos por entorno: make <entorno>-<acción>. prod-up exige CONFIRM=yes, igual que prod.
dev-up: ## Levanta dev (build + up)
	@$(MAKE) --no-print-directory ENV=dev up

stg-up: ## Levanta stg (build + up)
	@$(MAKE) --no-print-directory ENV=stg up

prod-up: ## Levanta prod (pide CONFIRM=yes)
	@$(MAKE) --no-print-directory ENV=prod prod

dev-down: ## Para dev (conserva volúmenes)
	@$(MAKE) --no-print-directory ENV=dev down

stg-down: ## Para stg (conserva volúmenes)
	@$(MAKE) --no-print-directory ENV=stg down

prod-down: ## Para prod (conserva volúmenes)
	@$(MAKE) --no-print-directory ENV=prod down

dev-restart: ## Reinicia dev
	@$(MAKE) --no-print-directory ENV=dev restart

stg-restart: ## Reinicia stg
	@$(MAKE) --no-print-directory ENV=stg restart

prod-restart: ## Reinicia prod
	@$(MAKE) --no-print-directory ENV=prod restart

dev-logs: ## Logs de dev
	@$(MAKE) --no-print-directory ENV=dev logs

stg-logs: ## Logs de stg
	@$(MAKE) --no-print-directory ENV=stg logs

prod-logs: ## Logs de prod
	@$(MAKE) --no-print-directory ENV=prod logs

dev-ps: ## Estado de dev
	@$(MAKE) --no-print-directory ENV=dev ps

stg-ps: ## Estado de stg
	@$(MAKE) --no-print-directory ENV=stg ps

prod-ps: ## Estado de prod
	@$(MAKE) --no-print-directory ENV=prod ps

dev-build: ## Construye imágenes de dev
	@$(MAKE) --no-print-directory ENV=dev build

stg-build: ## Construye imágenes de stg
	@$(MAKE) --no-print-directory ENV=stg build

prod-build: ## Construye imágenes de prod
	@$(MAKE) --no-print-directory ENV=prod build

dev-backup: ## Copia de seguridad de dev
	@$(MAKE) --no-print-directory ENV=dev backup

stg-backup: ## Copia de seguridad de stg
	@$(MAKE) --no-print-directory ENV=stg backup

prod-backup: ## Copia de seguridad de prod
	@$(MAKE) --no-print-directory ENV=prod backup

test: ## Ejecuta los tests de backend y frontend
	cd backend && npx vitest run
	cd frontend && npx tsc --noEmit -p . && npx vitest run
	@$(MAKE) --no-print-directory test-voice

test-voice: ## Tests de railboard-voice (en Docker, con Piper y FFmpeg reales)
	docker build -q --build-context scripts=./scripts --build-arg TTS_VOICES="es fr" --target test -t railboard-voice-test voice
	docker run --rm railboard-voice-test

build: ## Construye las imágenes del entorno
	$(COMPOSE) build

up: env-file ## Construye y levanta el entorno ENV
	@$(MAKE) --no-print-directory check-env
	$(COMPOSE) up -d --build
	@$(COMPOSE) ps

check-env: ## Valida que .env.<ENV> define lo obligatorio
	@grep -q '^ADMIN_PASSWORD=.\+' $(ENV_FILE) || { echo "ADMIN_PASSWORD vacío en $(ENV_FILE)"; exit 1; }
	@if [ "$(ENV)" = "prod" ]; then \
		grep -q '^ADMIN_PASSWORD=railboard$$' $(ENV_FILE) && { echo "ADMIN_PASSWORD no puede ser 'railboard' en prod"; exit 1; } || true; \
	fi

dev: ## Despliega el entorno de desarrollo
	@$(MAKE) --no-print-directory ENV=dev up

stg: ## Despliega el entorno de preproducción
	@$(MAKE) --no-print-directory ENV=stg up

prod: ## Despliega producción (pide confirmación con CONFIRM=yes)
	@if [ "$(CONFIRM)" != "yes" ]; then \
		echo "Vas a desplegar PRODUCCIÓN. Repite con: make prod CONFIRM=yes"; exit 1; \
	fi
	@$(MAKE) --no-print-directory ENV=prod up

down: ## Para el entorno ENV (conserva volúmenes)
	$(COMPOSE) down

restart: ## Reinicia los contenedores del entorno ENV
	$(COMPOSE) restart

logs: ## Sigue los logs del entorno ENV
	$(COMPOSE) logs -f --tail=100

ps: ## Estado de los contenedores del entorno ENV
	$(COMPOSE) ps

status: ps ## Alias de ps

VOICES ?= eu

voices: ## Instala voces sin conexión en el contenedor: make ENV=prod voices VOICES="eu eu-maider"
	$(COMPOSE) exec -T voice bash /srv/install-offline-voices.sh --voices-only $(VOICES)

dev-voices: ## Instala voces en dev: make dev-voices VOICES="eu eu-maider"
	@$(MAKE) --no-print-directory ENV=dev VOICES="$(VOICES)" voices

stg-voices: ## Instala voces en stg: make stg-voices VOICES="eu eu-maider"
	@$(MAKE) --no-print-directory ENV=stg VOICES="$(VOICES)" voices

prod-voices: ## Instala voces en prod: make prod-voices VOICES="eu eu-maider"
	@$(MAKE) --no-print-directory ENV=prod VOICES="$(VOICES)" voices

backup: ## Copia de seguridad de la base de datos del entorno ENV
	@mkdir -p backups
	$(COMPOSE) exec -T backend sh -c 'cat /app/data/data.db' > backups/$(ENV)-$$(date +%Y%m%d-%H%M%S).db
	@echo "Copia guardada en backups/"
