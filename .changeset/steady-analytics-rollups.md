---
'@modern-admin/core': minor
'@modern-admin/adapter-prisma': minor
'@modern-admin/adapter-drizzle': minor
'@modern-admin/system-prisma': minor
'@modern-admin/system-drizzle': minor
'@modern-admin/nest': minor
'@modern-admin/react': minor
'@modern-admin/i18n': patch
'@modern-admin/create': patch
---

Add opt-in daily and hourly dashboard rollups, scheduled backfill, scoped reads and targeted invalidation. To persist rollups, apply the new MaAnalyticsState and MaAnalyticsRollup models or the corresponding Drizzle tables and pass the system analyticsRollupStore to Modern Admin.
