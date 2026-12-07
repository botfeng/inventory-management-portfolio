# System Architecture

The system is a Next.js modular monolith. Pages and HTTP handlers share application services, with Prisma as the persistence boundary.

```mermaid
flowchart LR
  Shopper[Customer catalog] --> Public[Public routes and page queries]
  Operator[Administrative UI] --> Admin[Authenticated route handlers]
  Job[Scheduled export job] --> System[Token-protected job routes]
  Public --> Catalog[Catalog projection]
  Admin --> Auth[Session and permission checks]
  Admin --> Domain[Catalog, inventory, finance and workbook services]
  System --> Domain
  Catalog --> Prisma
  Domain --> Prisma
  Prisma --> DB[(SQLite or PostgreSQL)]
  Admin --> AI[AI tools and pending drafts]
  AI <--> DeepSeek[DeepSeek-compatible API]
  AI --> Prisma
  Admin --> Storage[Local uploads or COS adapter]
```

## Stock write path

```mermaid
flowchart TD
  A[Manual form or explicit AI draft confirmation] --> B[Check session, permission and input]
  B --> C[Validate document type and business reason]
  C --> D[Load product and warehouse balances]
  D --> E[Compute per-line deltas and reject negative balances]
  E --> F[Capture sale prices and purchase costs for sales]
  F --> G[Commit document, balance changes and audit in one transaction]
  G --> H[Finance aggregates eligible sale lines]
  G --> I[Optional linked reversal]
  I --> J[Apply inverse deltas to current balances and exclude reversed sales from active totals]
```

See [inventory service](../src/lib/inventory.ts) and [finance query](../src/lib/finance.ts). Transaction conflicts can surface as errors for the caller. The stock document is the operational record; the balance table is the current per-warehouse quantity. Workbook import updates catalog data and leaves inventory posting to stock operations.

AI combines local intent/model matching and model-selected tools. The server constrains tool access and budgets. The draft confirmation endpoint reloads an operator-owned draft and checks status and expiry before posting. AI model responses are external and were not exercised in the offline demo verification.
