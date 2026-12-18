CREATE TABLE "demo_organization" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE,
  "active" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "demo_membership" (
  "organizationId" TEXT NOT NULL REFERENCES "demo_organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "ma_user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "role" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("organizationId", "userId")
);
CREATE INDEX "demo_membership_userId_idx" ON "demo_membership"("userId");

CREATE TABLE "demo_tenant_author" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "demo_organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  UNIQUE ("organizationId", "id"),
  UNIQUE ("organizationId", "email")
);

CREATE TABLE "demo_tenant_post" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "demo_organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "authorId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "demo_tenant_post_organizationId_authorId_fkey"
    FOREIGN KEY ("organizationId", "authorId") REFERENCES "demo_tenant_author"("organizationId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "demo_tenant_post_organizationId_createdAt_id_idx" ON "demo_tenant_post"("organizationId", "createdAt", "id");
CREATE INDEX "demo_tenant_post_organizationId_authorId_idx" ON "demo_tenant_post"("organizationId", "authorId");
