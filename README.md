# ynov-webservice-1

Monorepo pnpm pour une stack micro-services TypeScript basée sur Bun, Effect, gRPC, MongoDB multi-base, Redis, Sentry, Biome et Docker.

## Structure

- `apps/api-gateway`: API Gateway HTTP qui agrège les 3 services gRPC.
- `apps/user-service`: micro-service utilisateurs.
- `apps/order-service`: micro-service commandes.
- `apps/notification-service`: micro-service notifications.
- `packages/contracts`: contrat gRPC partagé.
- `packages/platform`: utilitaires partagés pour Mongo, Redis, Sentry, gRPC et résilience.

## Démarrage local

```bash
pnpm install
cp .env.example .env
pnpm dev
```

## Contrôles

```bash
pnpm check
pnpm format
```

## Docker

```bash
pnpm docker:up
```
# ynov-webservice-1