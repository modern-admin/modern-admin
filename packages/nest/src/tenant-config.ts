import {
  tenantStorageKey,
  type CurrentAdmin,
  type IConfigStore,
  type ModernAdmin,
  type ConfigScope,
  type ConfigPageOptions,
} from '@modern-admin/core'
import { ForbiddenException } from '@nestjs/common'

/** Reuse the store's atomic key contract with an organization-specific owner. */
export function tenantConfigStore(
  store: IConfigStore,
  admin: ModernAdmin | undefined,
  principal: CurrentAdmin | undefined,
): IConfigStore {
  if (!admin?.options.tenancy) return store
  const tenant = admin.tenantContext(principal)
  if (!tenant) throw new ForbiddenException()
  const namespace = admin.options.tenancy.namespace ?? admin.rootPath
  const scopeId = (id: string | null) => tenantStorageKey(tenant, JSON.stringify(id), namespace)
  return {
    get: (scope, id, key) => store.get(scope, scopeId(id), key),
    set: (scope, id, key, value) => store.set(scope, scopeId(id), key, value),
    delete: (scope, id, key) => store.delete(scope, scopeId(id), key),
    list: async (scope, id) =>
      (await store.list(scope, scopeId(id))).map((entry) => ({
        ...entry,
        scopeId: id,
      })),
    ...(store.listPage
      ? {
          listPage: async (scope: ConfigScope, id: string | null, page: ConfigPageOptions) =>
            (await store.listPage!(scope, scopeId(id), page)).map((entry) => ({
              ...entry,
              scopeId: id,
            })),
        }
      : {}),
    ...(store.compareAndSet
      ? {
          compareAndSet: (
            scope: ConfigScope,
            id: string | null,
            key: string,
            expected: unknown,
            value: unknown,
          ) => store.compareAndSet!(scope, scopeId(id), key, expected, value),
        }
      : {}),
  }
}
