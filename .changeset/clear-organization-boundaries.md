---
'@modern-admin/core': minor
'@modern-admin/adapter-prisma': minor
'@modern-admin/adapter-drizzle': minor
'@modern-admin/nest': minor
'@modern-admin/graphql': minor
'@modern-admin/realtime': minor
'@modern-admin/react': minor
'@modern-admin/i18n': patch
'@modern-admin/feature-m2m': minor
'@modern-admin/feature-history': minor
'@modern-admin/system-prisma': minor
'@modern-admin/system-drizzle': minor
---

Add opt-in organization context, row ownership checks for Prisma and Drizzle, and a per-tab organization picker. Scope resource actions, configuration, audit and history reads, analytics, cached responses, data transfers, and realtime delivery to the verified organization. Existing single-organization hosts keep their schema. For tenant audit logs and webhooks, add the corresponding nullable `tenantId` columns in Prisma or use `tenantSystemTables()` in Drizzle before enabling those stores.
