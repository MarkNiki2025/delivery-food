COMPOSE = docker compose -f docker/compose.yml
COMPOSE_TEST = docker compose -f docker/compose.test.yml

.PHONY: up build down logs seed test e2e stripe-secret

up: docker/.env backend/.env frontend/.env
	$(COMPOSE) up -d

build: docker/.env backend/.env frontend/.env
	$(COMPOSE) up --build -d --renew-anon-volumes

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f

seed:
	$(COMPOSE) exec backend npx prisma db seed

test: backend/node_modules
	$(COMPOSE_TEST) up -d --wait
	cd backend && npm test -- --passWithNoTests && npm run test:e2e; \
	status=$$?; cd .. && $(COMPOSE_TEST) down; exit $$status

e2e: frontend/node_modules
	cd frontend && SEED_PASSWORD="$$(grep '^SEED_PASSWORD=' ../backend/.env | cut -d= -f2-)" npx playwright test

stripe-secret: backend/.env
	@$(COMPOSE) run --rm --no-deps stripe-cli 'stripe listen --api-key "$$STRIPE_SECRET_KEY" --print-secret'

docker/.env:
	cp docker/.env.example docker/.env

backend/.env:
	cp backend/.env.example backend/.env

frontend/.env:
	cp frontend/.env.example frontend/.env

frontend/node_modules: frontend/package-lock.json
	cd frontend && npm ci && touch node_modules

backend/node_modules: backend/package-lock.json
	cd backend && npm ci
	touch backend/node_modules
