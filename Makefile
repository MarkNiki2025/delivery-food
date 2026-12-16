COMPOSE = docker compose -f docker/compose.yml
COMPOSE_TEST = docker compose -f docker/compose.test.yml

.PHONY: up down logs seed test e2e stripe-secret

up:
	$(COMPOSE) up --build -d

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f

seed:
	@echo "seed: coming in task 3"

test:
	@echo "test: coming in task 2"

e2e:
	@echo "e2e: coming in task 9"

stripe-secret:
	@echo "stripe-secret: coming with payments"
