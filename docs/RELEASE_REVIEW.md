# Release Review

**Scope: de-branded portfolio snapshot.** The repository starts from a single sanitized source snapshot with no inherited commit history.

## Source audit

The original checkout provided application source, two Prisma schemas, four PostgreSQL migrations, container and proxy configuration, test fixtures and historical QA artifacts. No Git repository was present in that checkout, so commit dates, commit authorship and a complete Git timeline could not be verified. The identifiable engineering sequence includes the base schema, AI support, optional high-temperature fields, finance ledger, and the outbound reason validation present in current source. The deployment evidence supports Docker/Compose and Nginx in a cloud VM arrangement. The source contains Tencent-oriented deployment guidance. The specific current cloud provider is unverified.

## Reproduction results

| Check | Result |
| --- | --- |
| Frozen pnpm lockfile installation | Passed with Node 24.18.0 and pnpm 12.26.0 |
| Prisma SQLite and PostgreSQL schema validation | Passed |
| SQLite initialization and seed | Passed with schema-to-SQL generation and execution, then six fictional products, three series, opening receipt and one sale |
| Vitest | 28/28 across eight files |
| Next.js production build | Passed, including TypeScript. Turbopack emitted a file-tracing warning for the daily workbook module |
| Browser and HTTP smoke check | Passed login, public catalog field filtering, anonymous 401, direct sale entry, invalid reason and missing price rejection, insufficient stock, sale posting and reversal, financial totals and XLSX download |
| Gallery | Nine screenshots captured from the local app and reviewed as a contact sheet, including a 390px catalog viewport |
| Docker runtime, PostgreSQL runtime and external DeepSeek responses | Not run. PostgreSQL schema validated statically. AI credentials were not configured |

On this Windows host Prisma's direct schema push reported an engine error. The build guide uses the verified schema-to-SQL initialization instead. Browser checks are smoke coverage. The wider original end-to-end suite was excluded because it assumes original data and local account settings.

## Scope and sign-off

- See [security controls and exclusions](SECURITY.md) for the published scope.
- Ignore rules exclude test databases, generated SQL, credentials, caches and runtime uploads. Gallery images show the fictional local dataset.
- Confirm the current cloud provider before using a vendor name in a CV. Keep production access details private.
- No additional license grant is made by this portfolio snapshot.

## Suggested GitHub metadata

**Name** `inventory-management-portfolio`

**Description** Independently developed inventory and sales operations system for a commercial refrigeration distributor, featuring transactional stock records, finance, Excel workflows and AI-assisted inventory drafts.

**Topics** `inventory-management` `nextjs` `typescript` `prisma` `postgresql` `sqlite` `docker` `role-based-access-control` `exceljs` `deepseek` `software-engineering`
