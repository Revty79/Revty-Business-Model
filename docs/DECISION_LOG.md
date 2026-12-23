# Decision log

## 2026-12-22 · Foundation 0.1.0

| Decision | Reason and consequence |
| --- | --- |
| Independent npm workspaces and one Fastify process serving the compiled React client | One lockfile, one browser origin and a simple future reverse proxy. Vite runs separately only for development. |
| Node 24 LTS, stable Prisma 7, PostgreSQL 18 | Fits the local toolchain. Use the Prisma PostgreSQL adapter and keep CLI and generated client aligned. Pin compatible fixes for indirect effect and mysql2 packages reported by npm audit. |
| Native PostgreSQL helper plus optional Docker Compose | Supports local Windows verification without a Docker engine. Both bind to loopback and use separate persistence. |
| Terminal-authorized setup and manually shared invitations | No paid service or public registration. Only an operator with local access can issue the first key. Codes expire after 15 minutes for setup and 48 hours for invitations. |
| Single role per membership, one membership per user | Managers work through Partners. Administration is owner-only. Promotion is separate from joining. No owner transfer or self-deactivation. |
| Server sessions with a 12-hour absolute lifetime and in-process throttling | Supports immediate revocation with one small server. Revisit for multiple instances. |
| Transaction-scoped write lock, SQL constraints and audit protection trigger | Serializes authorization-sensitive writes in this small deployment and defends against concurrent bootstrap or redemption. |
| Editable display names, immutable login email in the profile | Email changes require an identity verification workflow that has not been defined. |
| Light default, device-local appearance preference, original SVG illustration | Avoid external font or image requests. Mobile uses a More menu for less frequent actions. |
| Read-only positive-profit split on Home and Financials | Explains the supplied model without simulated money, invented data or a calculation engine. No policy decision on outstanding financial cases. |
| Two named local databases, separate PostgreSQL roles, environment checks and installation markers | Block crossed targets before destructive work. Both can coexist on the same private local cluster. The production name is documentation only. |
| Deterministic fictional dataset with newly generated secrets | Stable domain records and dates make scenarios repeatable. A repeat seed preserves credentials. No known test password ships with the project. |
| Optional pgAdmin inspection with redacted views | Inspect both databases. Restrict direct edits to the development business name and log them. Use Revty for authority changes. A desktop import export supports Windows without Docker. |

For runtime background see the [Node release schedule](https://nodejs.org/en/about/previous-releases), [Prisma 7 guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7) and [PostgreSQL image persistence guidance](https://hub.docker.com/_/postgres).
