# HTTP API

All paths below are relative to the local demo. Browser login establishes an HTTP-only session. Administrative endpoints apply permission checks in their route handlers. Mutation requests from browsers should send the matching Origin.

| Area | Methods and paths |
| --- | --- |
| Health | GET `/api/health` |
| Public catalog | GET `/api/v1/products`, `/api/v1/products/{id}`, `/api/v1/catalog/series` |
| Authentication | POST `/api/v1/auth/login`, `/logout`, `/change-password` under the same auth prefix; GET `/api/v1/auth/me` |
| Inventory | GET/POST `/api/v1/admin/stock-documents`; POST `/api/v1/admin/stock-documents/{id}/reverse` |
| Catalog administration | GET/POST `/api/v1/admin/products`, `/series`, `/categories`; POST `/api/v1/admin/subseries`; item edits and moves in the associated route folders |
| Finance | GET `/api/v1/admin/finance?period=month`; POST `/api/v1/admin/finance/expenses`; DELETE `/api/v1/admin/finance/expenses/{id}` |
| Workbooks | POST `/api/v1/admin/excel/import`; GET `/api/v1/admin/excel/export`; GET/PUT/POST `/api/v1/admin/excel/daily-logs` and GET file by name |
| AI | POST admin `/api/v1/admin/ai/chat` and draft confirm/cancel; GET admin usage; separate customer status, chat and lead routes |
| Operations | Admin dashboard, audit, role, user, lead, upload and recommendation metadata routes; daily and weekly export job routes |

### Example sale body

```json
{
  "type": "OUT",
  "reasonCode": "SALE",
  "items": [
    { "productId": "<id from the local demo>", "quantity": 1, "actualUnitPriceCents": 188800 }
  ]
}
```

Invalid type/reason pairs or missing sale amounts return 400. Unauthenticated or unauthorized protected requests return 401 or 403. The public catalog exposes retail price and stock status. Exact inventory and purchase/wholesale prices are filtered from its projection. Excel flags are `purchase`, `wholesale`, `retail` and `inventory`; export also requires price and inventory read permissions. See [route implementations](../src/app/api/) and [validation](../src/lib/schemas.ts).
