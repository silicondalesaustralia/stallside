-- Custom calendar chips + title/comment overrides on batch chips
CREATE TABLE "CalendarNote" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "standId" TEXT,
    "dayKey" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3),
    "bindSourceType" TEXT,
    "bindSourceId" TEXT,
    "title" TEXT,
    "notes" TEXT,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CalendarNote_ownerId_dayKey_idx" ON "CalendarNote"("ownerId", "dayKey");
CREATE INDEX "CalendarNote_ownerId_bindSourceType_bindSourceId_idx" ON "CalendarNote"("ownerId", "bindSourceType", "bindSourceId");

ALTER TABLE "CalendarNote" ADD CONSTRAINT "CalendarNote_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
