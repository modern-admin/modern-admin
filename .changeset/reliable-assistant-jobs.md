---
'@modern-admin/core': patch
'@modern-admin/nest': minor
'@modern-admin/react': patch
'@modern-admin/i18n': patch
---

Fix assistant search and pagination, scope tool metadata to accessible resources, and protect chat history and provider settings. Deduplicate chat submissions and worker deliveries, and ignore late replies after switching chats. Custom queue workers that schedule retries should pass `true` as the second argument to `runChatJob` on attempts that will be retried.

Use the optional `aiAssistant.resolveCurrentAdmin` callback to refresh roles and tenant claims before processing a queued chat request.

Finish stalled assistant jobs with a failure if the worker has already started executing tools, and record a diagnostic status in the worker logs.
