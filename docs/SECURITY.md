# Security and Authorization Review

| Surface | Observed control |
| --- | --- |
| Authentication | Scrypt password hashing, hashed session tokens, expiry, HTTP-only cookies and login failure lockout |
| Authorization | Server-side permission checks; server-side field filtering in catalog and ledger reads |
| Stock integrity | Type/reason validation, sale-price gate, serializable stock transactions, duplicate reversal protection |
| AI writes | Permission- and actor-scoped drafts, explicit confirmation, expiry and application-owned posting |
| Job endpoints | Environment-supplied bearer token checked before workbook generation |
| Audit | Business changes retain actor and change details where recorded by the route/service |

## Public snapshot boundary

The allowlist includes application text source, ORM schemas and migrations, package configuration, selected deployment structure and test code. Replaced material includes the source catalog seed, production identifiers in UI/export strings, bootstrap password fallback and brand assets. The snapshot includes no original database, uploads, raw import fixtures, customer records, access credentials, server keys, private deployment manifests or Git history. The AI adapter remains in source and starts disabled. Screenshot data comes from the synthetic seed and local runtime.

## Scope and remaining review

This is a source and release-scope review, not an external security certification. Confirm publication rights for the source before choosing a license or opening a public repository. Preserve upstream package notices when redistributing dependencies. Avoid publishing production route links, storage configuration, environment files, test browser profiles and generated workbooks. Use separate credentials for any externally hosted demo. The original source and live environment are outside the scope of changes in this candidate.

The original checkout contains a hard-coded bootstrap password fallback. The portfolio removed it. This review did not verify whether any deployed account ever used it. Live credential rotation and production remediation are separate from this local deliverable.

The ledger read route filters finance fields by permission. The original stock posting response returns the newly posted document with its lines, including sale-time costs. The AI confirmation response also returns the posted document. Treat the demo as local-only and review these write responses before hosting a multi-user copy.
