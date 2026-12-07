ALTER TABLE "ProductCategory" ADD COLUMN "useCasesJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ProductCategory" ADD COLUMN "recommendationTagsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ProductCategory" ADD COLUMN "recommendationNotes" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Product" ADD COLUMN "lengthMm" INTEGER;
ALTER TABLE "Product" ADD COLUMN "depthMm" INTEGER;
ALTER TABLE "Product" ADD COLUMN "heightMm" INTEGER;
ALTER TABLE "StockDocument" ADD COLUMN "reasonCode" TEXT NOT NULL DEFAULT 'OTHER';

UPDATE "StockDocument"
SET "reasonCode" = CASE
  WHEN "type" = 'IN' THEN 'PURCHASE'
  WHEN "type" = 'OUT' THEN 'SALE'
  WHEN "type" = 'COUNT' THEN 'COUNT'
  WHEN "type" = 'ADJUST' THEN 'CORRECTION'
  ELSE 'OTHER'
END;

WITH parsed AS (
  SELECT "id", regexp_match("specification", '([0-9]{2,5})\s*[*xX×]\s*([0-9]{2,5})\s*[*xX×]\s*([0-9]{2,5})') AS dims
  FROM "Product"
)
UPDATE "Product" AS p
SET "lengthMm" = parsed.dims[1]::INTEGER,
    "depthMm" = parsed.dims[2]::INTEGER,
    "heightMm" = parsed.dims[3]::INTEGER
FROM parsed
WHERE p."id" = parsed."id" AND parsed.dims IS NOT NULL;

CREATE TABLE "AiConversation" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "audience" TEXT NOT NULL,
  "sessionHash" TEXT,
  "userId" TEXT,
  "model" TEXT NOT NULL,
  "messageCount" INTEGER NOT NULL DEFAULT 0,
  "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AiConversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "AiMessage" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "conversationId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "toolName" TEXT,
  "toolPayload" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AiMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AiConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AiUsageLog" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "audience" TEXT NOT NULL,
  "userId" TEXT,
  "ipHash" TEXT,
  "model" TEXT NOT NULL,
  "promptTokens" INTEGER NOT NULL DEFAULT 0,
  "cacheHitTokens" INTEGER NOT NULL DEFAULT 0,
  "completionTokens" INTEGER NOT NULL DEFAULT 0,
  "estimatedCostMicros" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'SUCCESS',
  "latencyMs" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AiUsageLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "AiActionDraft" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "conversationId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "reasonCode" TEXT NOT NULL,
  "payloadJson" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "confirmedAt" TIMESTAMP(3),
  "stockDocumentId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AiActionDraft_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AiConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AiActionDraft_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "SalesLead" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "conversationId" TEXT,
  "name" TEXT NOT NULL DEFAULT '',
  "contactType" TEXT NOT NULL,
  "contact" TEXT NOT NULL,
  "storeType" TEXT NOT NULL DEFAULT '',
  "requirementSummary" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'NEW',
  "consentAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesLead_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AiConversation"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "AiConversation_audience_lastActiveAt_idx" ON "AiConversation"("audience", "lastActiveAt");
CREATE INDEX "AiConversation_sessionHash_idx" ON "AiConversation"("sessionHash");
CREATE INDEX "AiConversation_userId_idx" ON "AiConversation"("userId");
CREATE INDEX "AiMessage_conversationId_createdAt_idx" ON "AiMessage"("conversationId", "createdAt");
CREATE INDEX "AiUsageLog_createdAt_idx" ON "AiUsageLog"("createdAt");
CREATE INDEX "AiUsageLog_ipHash_createdAt_idx" ON "AiUsageLog"("ipHash", "createdAt");
CREATE INDEX "AiUsageLog_userId_createdAt_idx" ON "AiUsageLog"("userId", "createdAt");
CREATE INDEX "AiActionDraft_actorId_status_idx" ON "AiActionDraft"("actorId", "status");
CREATE INDEX "AiActionDraft_expiresAt_idx" ON "AiActionDraft"("expiresAt");
CREATE INDEX "SalesLead_status_createdAt_idx" ON "SalesLead"("status", "createdAt");
