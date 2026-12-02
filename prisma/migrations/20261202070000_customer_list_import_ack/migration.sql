-- CreateTable
CREATE TABLE "CustomerListImportAck" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "segmentId" TEXT,
    "version" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "contactCount" INTEGER NOT NULL,
    "listName" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerListImportAck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomerListImportAck_ownerId_createdAt_idx" ON "CustomerListImportAck"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "CustomerListImportAck_segmentId_idx" ON "CustomerListImportAck"("segmentId");

-- AddForeignKey
ALTER TABLE "CustomerListImportAck" ADD CONSTRAINT "CustomerListImportAck_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerListImportAck" ADD CONSTRAINT "CustomerListImportAck_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "CustomerSegment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
