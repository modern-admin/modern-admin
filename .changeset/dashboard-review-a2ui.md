---
'@modern-admin/core': minor
'@modern-admin/nest': minor
'@modern-admin/react': minor
'@modern-admin/i18n': patch
'@modern-admin/system-drizzle': minor
'@modern-admin/system-prisma': minor
---

Stage assistant dashboard edits in a private draft for each turn. The A2UI review card shows individual changes and the full dashboard before and after the edit. Only the requesting dashboard editor can apply, discard or undo the proposal. A later dashboard save invalidates outstanding actions.

Built-in configuration stores support conditional writes across workers. Custom stores can implement `compareAndSet` for the same protection across processes. Custom clients can use `reviewAssistantDashboard` to open a task's preview and send decisions.
