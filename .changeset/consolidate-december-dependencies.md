---
'@modern-admin/auth-better-auth': patch
'@modern-admin/cache-redis': patch
'@modern-admin/create': patch
'@modern-admin/feature-upload': patch
'@modern-admin/graphql': patch
'@modern-admin/license': patch
'@modern-admin/nest': patch
'@modern-admin/queue': patch
'@modern-admin/react': patch
'@modern-admin/ui': patch
'@modern-admin/web': patch
---

Refresh stable dependencies across the framework. This includes Better Auth,
the AI SDK, BullMQ, ioredis, GraphQL WebSocket support, Radix UI, Tiptap, and Vite.
Align generated projects and custom UI workspaces with the updated dependencies,
and use Redis 8.12.1 in the generated Compose configuration.
