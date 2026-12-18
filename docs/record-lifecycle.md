# Record versions and recycle bin

Enable either feature per resource. Run the database migration before enabling
the options. Prisma and Drizzle provide the required conditional writes and
archive filtering.

To try both features without configuring a resource, open **Record lifecycle**
in the Prisma demo.

```ts
const options = {
  optimisticLock: { field: 'revision' },
  recycleBin: { field: 'deletedAt' },
} satisfies ResourceOptions
```

In Prisma, add nullable `revision String?` and `deletedAt DateTime?` fields,
then migrate and regenerate the client. In Drizzle, use a nullable text
column and a nullable datetime column. For PostgreSQL use
`text('revision')` and `timestamp('deleted_at', { withTimezone: true })`.
Use the adapter's field paths, so the Drizzle example sets
`recycleBin: { field: 'deleted_at' }`.

## Optimistic locking

The Prisma and Drizzle adapters generate a new UUID v7 revision when creating
or updating a protected record. Existing rows can keep a null revision until
their first write. The API reports `unversioned` for those rows.
If another writer changes the row first, the edit is rejected atomically.
The web form keeps the administrator's changes on screen until they choose
**Load latest version**. That button replaces the form values with the
saved values.

- REST returns `record.version` from the show action. Send its value in a
  quoted `If-Match` header with
  `PATCH /resources/:resourceId/records/:recordId/actions/edit`. A missing
  or stale version produces HTTP 409 with the message key
  `record:versionConflict`. Paths are relative to the admin API base.
- GraphQL exposes `modernAdminVersion` on protected resources. Pass it as
  `expectedVersion` to the update mutation. A stale version produces the
  GraphQL error code `RECORD_CONFLICT`.
- Server code calling the built-in edit action passes `expectedVersion`
  on the action request. Use the built-in edit handler and add custom logic
  through hooks.

Writers that use the ORM directly must rotate the revision in the same
database write and invalidate the affected Modern Admin caches.

## Recycle bin

Delete and bulk-delete actions move records to the resource's recycle bin.
The active list, search and record views exclude them. Restoration returns
the original record with its attachments and relations.

The list toolbar opens the recycle bin. With a role matrix or API keys,
grant `trash` to read it and `restore` to restore records. By default,
`trash` also requires `list` access and `restore` requires access to
`trash` and `edit`. Hosts with custom row-level policies should configure
`actions.trash` and `actions.restore` for their application. The built-in
trash action inherits `list.before` hooks unless overridden.

REST lists archived records with
`GET /resources/:resourceId/actions/trash` and restores with
`POST /resources/:resourceId/records/:recordId/actions/restore`, relative
to the admin API base. In GraphQL, use the generated `<resource>Trash`
query and `<resource>Restore` mutation.

Archiving and restoring a protected record also rotate its revision. Archived
rows still occupy database unique keys. The recycle bin has no permanent-delete
action or automatic retention. Application-specific delete hooks must preserve
any data needed to restore the record.
