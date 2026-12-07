# Commercial Refrigeration Inventory Management

English · [简体中文](README_CN.md)

A full-stack inventory and operations system built for a commercial refrigeration distributor and delivered for day-to-day use. This portfolio is a runnable, de-branded snapshot with fictional data.

[Engineering case study](docs/PORTFOLIO.md) · [Architecture](docs/ARCHITECTURE.md) · [Run locally](docs/BUILD_GUIDE.md) · [Screenshot gallery](media/README.md)

## Project Ownership & Engineering Contributions

**Independent Developer & Technical Lead.** I independently led requirements discovery, data and system design, application implementation, testing, cloud deployment, and operational handover. I used AI-assisted development and owned implementation, verification, and release decisions.

- **Digitized inventory operations.** Designed stock documents and warehouse balances, including transactional posting and linked reversals with audit records.
- **Connected sales to finance.** Captured actual selling prices and purchase-cost snapshots in sale lines. Historical margin remains tied to the recorded sale, even when catalog prices change.
- **Retained a familiar data workflow.** Implemented workbook import and export around hierarchical product data, optional prices and quantities, and scheduled inventory exports.
- **Integrated an AI assistant with human approval.** Connected an OpenAI-compatible DeepSeek client to scoped data tools and inventory drafts. Server-side confirmation governs posting.

## Real-World Business Application

The original system serves a regional distributor of a commercial refrigeration brand in China. Its users maintain equipment catalogs, check available stock, record inventory movements, and track sales and operating expenses. The original deployment supports a distributor's operations and has no role as the manufacturer's headquarters system.

## Core Features

| Area | Implemented workflow |
| --- | --- |
| Catalog | Series, subseries, categories, product models, category images, pricing and price history |
| Inventory | Receipts, issues, stocktaking, adjustments, balance checks and whole-document reversal |
| Finance | Sale-time cost snapshots, period summaries and recorded expenses with soft deletion |
| Excel | Validated import, per-series export and scheduled inventory snapshots |
| Access control | Password login, database-backed sessions, roles, permissions and audit history |
| AI | Administrative inventory queries and drafts, plus a separately gated customer recommendation flow |

## System Architecture and Technology Stack

Next.js App Router and React render the storefront and admin UI. TypeScript route handlers validate requests with Zod and delegate to domain services. Prisma provides SQLite for the local demo and PostgreSQL for the container deployment. ExcelJS handles workbooks, Sharp handles uploaded image processing, and Vitest and Playwright cover regression and smoke checks. The original cloud layout uses Docker Compose and an Nginx reverse proxy. [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Deployment](docs/DEPLOYMENT.md)

## Screenshots

![Stock overview from a local installation with fictional data](media/screenshots/dashboard.png)

[Catalog, product management, stock posting, stock ledger, categories, Excel and finance screenshots](media/README.md). The application UI is Chinese.

## Source Code Navigation

| Start here | Implementation |
| --- | --- |
| Stock posting and reversal | [inventory.ts](src/lib/inventory.ts) · [request schema](src/lib/schemas.ts) |
| Finance reporting | [finance.ts](src/lib/finance.ts) · [money and date calculations](src/lib/finance-calculations.ts) |
| Catalog and workbook workflows | [catalog.ts](src/lib/catalog.ts) · [category moves](src/lib/catalog-move.ts) · [excel.ts](src/lib/excel.ts) |
| Sessions and roles | [auth.ts](src/lib/auth.ts) · [permissions.ts](src/lib/permissions.ts) |
| AI tools and drafts | [service.ts](src/lib/ai/service.ts) · [draft confirmation](src/app/api/v1/admin/ai/actions/%5Bid%5D/confirm/route.ts) |
| HTTP contracts | [API guide](docs/API.md) |

## Local Development & Deployment

Use Node.js 24, pnpm 12 and a fresh local SQLite database. The [build guide](docs/BUILD_GUIDE.md) covers seeding, local credentials, browser verification and production build commands. The [deployment guide](docs/DEPLOYMENT.md) covers an isolated PostgreSQL container example.

## Security & Data Privacy

The snapshot ships fictional SKUs, money amounts and inventory movements. Original customer data, storage assets, operational credentials and deployment files are kept private. AI defaults to disabled. See the [security and authorization review](docs/SECURITY.md) and [release checklist](docs/RELEASE_REVIEW.md).
