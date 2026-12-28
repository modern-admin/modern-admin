-- Prisma 8 expects @unique and @@unique to be backed by standalone unique indexes.
BEGIN;

ALTER TABLE "demo_tenant_post" DROP CONSTRAINT "demo_tenant_post_organizationId_authorId_fkey";
ALTER TABLE "demo_organization" DROP CONSTRAINT IF EXISTS "demo_organization_name_key";
ALTER TABLE "demo_tenant_author"
  DROP CONSTRAINT IF EXISTS "demo_tenant_author_organizationId_email_key",
  DROP CONSTRAINT IF EXISTS "demo_tenant_author_organizationId_id_key";

CREATE UNIQUE INDEX IF NOT EXISTS "demo_organization_name_key" ON "demo_organization"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "demo_tenant_author_organizationId_email_key"
  ON "demo_tenant_author"("organizationId", "email");
CREATE UNIQUE INDEX IF NOT EXISTS "demo_tenant_author_organizationId_id_key"
  ON "demo_tenant_author"("organizationId", "id");

ALTER TABLE "demo_tenant_post" ADD CONSTRAINT "demo_tenant_post_organizationId_authorId_fkey"
  FOREIGN KEY ("organizationId", "authorId") REFERENCES "demo_tenant_author"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
