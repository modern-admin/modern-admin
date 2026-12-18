---
'@modern-admin/core': patch
'@modern-admin/nest': patch
'@modern-admin/feature-upload': patch
---

Preview selected records for bulk edit by intersecting the selection with the current filters. Keep the 5,000-row limit for all-matching previews.

Retire finished entries from the shared upload sweeper. Retain removal markers separately so late saves still reject deleted uploads without scanning their history.
