import { createHash } from 'node:crypto'
import { ForbiddenException } from '@nestjs/common'
import {
  canAccessRelationPath,
  ForbiddenError,
  resolveRelationPath,
  stableStringify,
  type BaseResource,
  type CurrentAdmin,
  type FilterMap,
  type ModernAdmin,
  type ModernAdminOptions,
} from '@modern-admin/core'

export const transferDigest = (value: string): string =>
  createHash('sha256').update(value).digest('hex')

export function transferNamespace(options: ModernAdminOptions): string | undefined {
  if (options.tenancy) return options.tenancy.namespace ?? options.rootPath ?? '/admin'
}

export function transferQueueOptions(options: ModernAdminOptions): { prefix?: string } {
  const namespace = transferNamespace(options)
  return namespace === undefined
    ? {}
    : { prefix: `modern-admin-transfer-${transferDigest(namespace)}` }
}

export async function assertTransferFilters(
  admin: ModernAdmin,
  resource: BaseResource,
  filters: FilterMap | undefined,
  principal: CurrentAdmin,
): Promise<void> {
  const context = admin.propertyAccessContext(resource, principal)
  for (const path of Object.keys(filters ?? {})) {
    try {
      const configured = resource.decorate().getPropertyByKey(path)
      const entries = resolveRelationPath(resource, path, (id) =>
        admin.resourceForPrincipal(id, principal),
      )
      if (
        (await canAccessRelationPath(entries, context)) &&
        (!configured || (await configured.isAccessible(context)))
      )
        continue
    } catch {
      // Invalid and inaccessible filter paths share the same response.
    }
    throw new ForbiddenException()
  }
}

export async function transferScope(admin: ModernAdmin, principal: CurrentAdmin): Promise<string> {
  const permissions = admin.options.rolesResourceId
    ? await admin.getRolePermissions(principal.role)
    : null
  const scope: unknown[] = [principal, permissions, admin.tenantContext(principal)]
  const namespace = transferNamespace(admin.options)
  if (namespace !== undefined) scope.push(namespace)
  return transferDigest(stableStringify(scope))
}

export async function resolveTransferIdentity(
  admin: ModernAdmin,
  resolve: (id: string) => Promise<CurrentAdmin | null>,
  owner: string,
  tenantId?: string,
): Promise<CurrentAdmin | null | undefined> {
  if (admin.options.tenancy ? !tenantId : tenantId !== undefined) return null
  const identity = await resolve(owner)
  if (!identity || identity.id !== owner) return null
  if (!admin.options.tenancy) return identity
  try {
    return await admin.resolveTenantPrincipal(identity, tenantId)
  } catch (error) {
    if (error instanceof ForbiddenError) return null
    throw error
  }
}
