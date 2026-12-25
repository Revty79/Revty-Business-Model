# Working on Revty

- Read [the master plan](docs/MASTER_DEVELOPMENT_PLAN.md) before making changes. Confirm the authorized pass and stay within its scope. A planned pass is not authorization to start it.
- Preserve the [permanent principles and established financial rules](docs/BUSINESS_MODEL_SPECIFICATION.md). Never silently alter compensation rules or settle unresolved policy. Record ambiguities in [open questions](docs/OPEN_QUESTIONS.md).
- Keep Revty independent. Preserve previously working functionality and server-side access control. Keep simulations separate from real transactions. Never add real payment or payroll execution to this proof of concept.
- Keep private credentials, generated clients, test data, logs, screenshots, build output and database volumes out of Git. Never expose credentials in financial views, logs or audits.
- Use version-controlled Prisma migrations. Never introduce destructive database changes without documenting a safe migration path, backup, verified isolated restore, compatibility plan and rollback. Keep closed history locked and corrections traceable.
- Update the [decision log](docs/DECISION_LOG.md) for significant decisions and maintain the [changelog](docs/CHANGELOG.md). Keep setup and test instructions synchronized.
- Run relevant regressions, type checking and a production build. Check actual exit codes. Inspect mobile and desktop results for UI changes. Report incomplete work, failures, skipped steps and limitations honestly.
- Use only a private local database for development. Do not touch another project, server, deployment or shared database without separate authorization.

## Equality and financial history

Every working partner has equal inherent value. Give all accepted hours identical weight within each applicable period, including peer teaching and learning. Preserve ordinary access and require explicit operational reasons for restricted duties. See the [foundational principles](docs/FOUNDATIONAL_BUSINESS_PRINCIPLES.md).

Preserve fixed 10/20/70 as the original simulator control. The [financial revision](docs/FINANCIAL_MODEL_REVISION.md) supersedes permanent percentage locking. In Pass 6C and later calculations, permit nonnegative owner and growth shares totaling at most 50%, derive workers as the entire remainder and preserve exact period configurations and all original simulations. [Annual surplus](docs/ANNUAL_SURPLUS_DISTRIBUTION.md) follows accepted annual time with no second ownership deduction.

Keep 1.0.0, monthly-2.0.0 and annual-1.0.0 reproducible. See the [reconciliation rules](docs/FINANCIAL_RECONCILIATION_RULES.md). Retain source references and immutable period inputs and results. Give separately authorized variations their own identifiers. Run all three deterministic populations with `npm.cmd run test:engine`. Keep owner-only scenarios private and distinguish public-to-team simulations from any future operating authorization.

## Experimental integrity

The purpose of this application is to objectively evaluate the Revty Business Model.

The application must preserve the owner's established business philosophy and allow participant behavior to develop naturally.

Features intended to artificially encourage participation, increase productivity, influence motivation, reward specific behaviors or manufacture favorable experimental outcomes must be excluded from the baseline model.

Operational tools may facilitate necessary business functions, financial transparency, coordination, safety, education, communication and accurate recordkeeping.

The application must preserve evidence of successful and unsuccessful outcomes, including evidence that contradicts the original hypothesis.

Future development agents must distinguish between

- Established business model requirements.
- Necessary operational infrastructure.
- Experimental measurements.
- Optional interventions that could influence the results.

Optional experimental interventions require explicit owner authorization before implementation or activation.
