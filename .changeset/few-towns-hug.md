---
'@modern-admin/core': patch
'@modern-admin/adapter-prisma': patch
'@modern-admin/documents': patch
'@modern-admin/nest': patch
'@modern-admin/react': patch
'@modern-admin/feature-json-by-key': patch
'@modern-admin/feature-upload': patch
---

Isolate cached role permissions per deployment and use organization context when computing action access and activity features. Check archive permissions against the target record, verify previewed CSV targets before updating, reject unsafe numeric import keys, and protect shared media files when editing or deleting JSON-backed records.

Use the verified organization for property access in API responses and transfers. Separate background export and bulk edit queues by deployment namespace. Reject CSV numeric cells that would lose precision, use draft role permissions in nested access checks, validate media providers during late resource registration, and reuse loaded archive rows during permission checks.

Resolve foreign keys that include the organization column within the verified organization. Isolate AI assistant queues and task claims by deployment namespace. Use the standard workspace range for the new documents dependencies.

Translate the accessible names of close buttons in the new admin dialogs.
