---
'@modern-admin/core': patch
'@modern-admin/create': patch
'@modern-admin/feature-upload': minor
'@modern-admin/feature-json-by-key': patch
'@modern-admin/nest': minor
'@modern-admin/react': patch
'@modern-admin/i18n': patch
---

Resolve roles in generated Prisma apps and deny access when a configured role matrix is missing. Invalidate resource caches after custom submissions by default. Use atomic storage for shared dashboard saves and reject conflicting revisions. Track pending uploads in a shared store, scope drafts to the signed-in operator, and export standard JSON and CSV.

Existing users with role enforcement need a registered roles resource and a permission matrix for each assigned role. Dashboard API callers should send the quoted revision from GET in the If-Match header on PUT. Hosts can use pendingStore to enable multi-replica upload cleanup.
