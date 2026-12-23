# Working on Revty

- Read [the master plan](docs/MASTER_DEVELOPMENT_PLAN.md) before making changes. Confirm the authorized pass and stay within its scope. A planned pass is not authorization to start it.
- Preserve the [permanent principles and established financial rules](docs/BUSINESS_MODEL_SPECIFICATION.md). Never silently alter compensation rules, add editable percentages or settle unresolved policy. Record ambiguities in [open questions](docs/OPEN_QUESTIONS.md).
- Keep Revty independent. Preserve previously working functionality and server-side access control. Keep simulations separate from real transactions. Never add real payment or payroll execution to this proof of concept.
- Keep private credentials, generated clients, test data, logs, screenshots, build output and database volumes out of Git. Never expose credentials in financial views, logs or audits.
- Use version-controlled Prisma migrations. Never introduce destructive database changes without documenting a safe migration path, backup, verified isolated restore, compatibility plan and rollback. Keep closed history locked and corrections traceable.
- Update the [decision log](docs/DECISION_LOG.md) for significant decisions and maintain the [changelog](docs/CHANGELOG.md). Keep setup and test instructions synchronized.
- Run relevant regressions, type checking and a production build. Check actual exit codes. Inspect mobile and desktop results for UI changes. Report incomplete work, failures, skipped steps and limitations honestly.
- Use only a private local database for development. Do not touch another project, server, deployment or shared database without separate authorization.
