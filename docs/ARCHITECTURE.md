# Architecture

Revty is a single-business, same-origin application. The browser renders React pages. Fastify validates inputs, resolves the session, applies authorization and coordinates PostgreSQL writes through Prisma. No other project, identity provider, payment service or mail account is required.

## Repository map

| Path | Responsibility |
| --- | --- |
| `apps/web` | React Router views, accessible forms, Tailwind and component styles, local font and SVG artwork. |
| `apps/api/src` | Fastify routes, validation, session and audit helpers, server, owner-key and seed commands. |
| `apps/api/prisma` | Schema and ordered SQL migrations. Generated client goes into ignored `apps/api/generated`. |
| `packages/shared` | TypeScript view contracts, role labels and display version. No server configuration. |
| `tests` | Real PostgreSQL API tests and browser journeys. |
| `infrastructure` | Dockerfile, local setup, native database and isolated test runners. |
| `docs` | Decisions, rules, test results, plan and open questions. |

One npm workspace lockfile coordinates dependencies. Keep shared interfaces small. API authorization never relies on TypeScript, URL visibility or the displayed role. No financial or scheduling service exists.

## Runtime

- Production build output uses `dist/apps/api/src/server.js` plus `apps/web/dist`. Fastify serves static assets, React Router history fallback for HTML requests and JSON at `/api/*`. Start from the repository root.
- Development uses Vite on port 4317 forwarding `/api` to Fastify on 4318. Keep the configured browser origin exact. Vite reads port values independently of the API environment to keep production React builds reproducible.
- Native development uses PostgreSQL on 127.0.0.1 port 55439. The optional Compose stack maps the same loopback ports to a private service network with a PostgreSQL 18 named volume and a non-root Node application. It applies migrations on app startup. The native and container data directories are independent.
- Within a process, application state lives in PostgreSQL except in-memory request throttling. The browser retains only the appearance preference in local storage and a session cookie. It reloads membership after writes, when focused and every minute while visible. Every protected request loads the live role and status.
- Mutations run with a short PostgreSQL transaction and a transaction-scoped advisory lock shared by Revty writes. The server rechecks authority inside the lock. This deliberately serializes a small proof-of-concept workload, including setup and acceptance, and commits audit events with their actions. Revisit contention before higher-volume modules.

## Next boundaries

Future financial calculations need a pure, independently testable domain implementation with explicit exact inputs and verifiable outputs. The simulator must keep scenarios distinguishable from historical events. Follow the [specification](BUSINESS_MODEL_SPECIFICATION.md) and [open questions](OPEN_QUESTIONS.md). No implementation is included here. Future Ubuntu/Caddy integration, proxy trust, TLS and backup testing require separate work and authorization.
