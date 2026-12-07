# Engineering Case Study

[简体中文](PORTFOLIO_CN.md)

## Role and business context

As Independent Developer & Technical Lead, I translated a commercial refrigeration distributor's product, inventory and sales workflows into a full-stack system. I led requirements discovery, system design, implementation, testing, cloud deployment and delivery. The live operational use belongs to the distributor. This release candidate demonstrates the same workflows with fictional SKUs and a separate database.

## Inventory integrity

I modeled the business around a stock document and its lines, with a separate current warehouse balance. A write validates available stock and records before/after quantities, then commits the document, balance and audit entry together. Correcting an erroneous document creates a linked reversal with inverse deltas. This supports operational traceability while preserving later inventory activity.

An actual incident exposed a mismatch between the quick-entry form's stock type and its default reason. The correction initialized both from the same entry mode, filtered visible reasons and added server-side type/reason validation. The local browser smoke check covers the direct sale entry and validates that missing prices and mismatched reasons are rejected. [Inventory service](../src/lib/inventory.ts) · [Browser check](../scripts/verify-demo.mjs)

## Financial records and workbook compatibility

Historical margin uses the quantity, actual sale price and purchase cost stored at posting. This keeps future repricing independent of reported historical margin. The workbook layout follows the catalog hierarchy and preserves a familiar spreadsheet workflow, with optional money and inventory fields. [Finance service](../src/lib/finance.ts) · [Workbook service](../src/lib/excel.ts)

## AI integration and delivery

The assistant queries scoped tools and proposes changes through actor-bound drafts. An operator confirms an action and supplies any required sale prices before the inventory service runs. I kept the same domain checks on assisted and manual workflows. The cloud layout uses Docker Compose, a reverse proxy, PostgreSQL and persistent storage. [AI service](../src/lib/ai/service.ts) · [Deployment](DEPLOYMENT.md)
