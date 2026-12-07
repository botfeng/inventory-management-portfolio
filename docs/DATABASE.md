# Database Design

The [SQLite schema](../prisma/schema.prisma) powers local development. The [PostgreSQL schema](../prisma/schema.postgresql.prisma) and [SQL migrations](../prisma/migrations) support container deployment. This diagram shows operational relationships. The Prisma definitions are the full reference.

```mermaid
erDiagram
  CatalogSeries ||--o{ Subseries : groups
  CatalogSeries ||--o{ ProductCategory : groups
  Subseries o|--o{ ProductCategory : groups
  CatalogSeries ||--o{ Product : groups
  Subseries o|--o{ Product : groups
  ProductCategory ||--o{ Product : classifies
  ProductCategory ||--o{ CategoryImage : owns
  Product ||--o{ PriceHistory : tracks
  Product ||--o{ InventoryBalance : counts
  Warehouse ||--o{ InventoryBalance : holds
  Warehouse ||--o{ StockDocument : scopes
  StockDocument ||--o{ StockDocumentItem : contains
  StockDocument o|--o| StockDocument : reverses
  Product ||--o{ StockDocumentItem : moves
  User ||--o{ Session : opens
  User ||--o{ UserRole : receives
  Role ||--o{ UserRole : links
  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : links
  User ||--o{ StockDocument : posts
  User o|--o{ AuditLog : performs
  User ||--o{ FinancialExpense : creates
  AiConversation ||--o{ AiMessage : contains
  AiConversation ||--o{ AiActionDraft : contains
```

- Inventory balances have a unique product/warehouse pair. A reversal references a unique original document and stores inverse line deltas.
- Currency uses integer cents. Legacy rows may have null actual and purchase unit prices, so finance skips them rather than inferring values.
- Finance groups periods in Asia/Shanghai. Reversed sales and deleted expenses retain ledger records and are excluded from active totals.
- User-role and role-permission join tables represent many-to-many grants. Session records store token hashes and expiry.
- Additional tables hold settings, AI usage and customer leads. The demo initializes no customers, suppliers, leads or conversations.
