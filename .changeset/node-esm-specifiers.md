---
'@modern-admin/core': patch
'@modern-admin/nest': patch
'@modern-admin/queue': patch
---

Publish complete relative import specifiers so the packages load in plain Node ESM and keep their types under `moduleResolution: nodenext`.
