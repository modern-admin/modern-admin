CREATE TABLE "demo_lifecycle_record" (
  "id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "notes" TEXT,
  "attachment" TEXT,
  "revision" UUID,
  "deletedAt" TIMESTAMPTZ(3),
  CONSTRAINT "demo_lifecycle_record_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "demo_lifecycle_record_title_key" ON "demo_lifecycle_record" ("title");
