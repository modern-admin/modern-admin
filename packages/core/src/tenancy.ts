import { z } from 'zod'
import type { BaseResource } from './adapters/base-resource.js'
import { ForbiddenError } from './errors'
import type { CurrentAdmin } from './ports/current-admin.js'

export const tenantHeader = 'x-modern-admin-tenant'

export const tenantIdZ = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)

export const tenantContextZ = z.object({
  tenantId: tenantIdZ,
  role: z.string().min(1),
  accessVersion: z.string().min(1),
})

export type TenantContext = Readonly<z.infer<typeof tenantContextZ>>

export interface TenantMembership {
  id: string
  name: string
}

export interface TenantOptions {
  /** Unique deployment identifier when several applications share a cache or bus. */
  namespace?: string
  /** Resolve active membership from the authenticated identity. */
  resolve(admin: CurrentAdmin, requestedId?: string): Promise<TenantContext | null>
  /** Read the stored organization for an authenticated API key. Unbound keys are denied. */
  resolveApiKeyTenant?(admin: CurrentAdmin): Promise<string | null>
  /** Organizations available to the authenticated session before it selects one. */
  list?(admin: CurrentAdmin): Promise<TenantMembership[]>
}

export const resourceTenancyZ = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('tenant'), field: z.string().regex(/^[A-Za-z_][A-Za-z_0-9]*$/) }),
  z.object({ mode: z.literal('sharedReadOnly') }),
  z.object({ mode: z.literal('platform') }),
])

export type ResourceTenancy = z.infer<typeof resourceTenancyZ>

/** Use in stores whose existing keys contain a resource ID or scope owner. */
export function tenantStorageKey(
  tenant: Pick<TenantContext, 'tenantId'> | undefined,
  key: string,
  namespace = '',
): string {
  return tenant ? `tenant:v1:${JSON.stringify([namespace, tenant.tenantId, key])}` : key
}

export function requestedTenant(headers: Record<string, unknown> | undefined): string | undefined {
  if (headers?.[tenantHeader] == null) return undefined
  const parsed = tenantIdZ.safeParse(headers[tenantHeader])
  // An invalid explicit selection must never trigger automatic selection.
  return parsed.success ? parsed.data : ''
}

/** One registry per opted-in admin. A plain object or a principal from a different
 * admin cannot stand in for a verified membership. */
export class TenantResolver {
  private readonly tenants = new WeakMap<
    CurrentAdmin,
    { context: TenantContext; identity: CurrentAdmin }
  >()
  private readonly policies = new Map<string, ResourceTenancy>()

  constructor(private readonly options: TenantOptions) {}

  mode(id: string) {
    return this.policies.get(id)?.mode
  }

  context(principal?: CurrentAdmin): TenantContext | undefined {
    return principal ? this.tenants.get(principal)?.context : undefined
  }

  configure(resources: BaseResource[], rolesResourceId?: string): void {
    const ids = new Set<string>()
    const policies = resources.map((resource) => {
      const { id, options } = resource.decorate()
      if (ids.has(id)) throw new Error(`Duplicate resource id "${id}" in organization mode`)
      ids.add(id)
      const parsed = resourceTenancyZ.safeParse(options.tenancy)
      if (!parsed.success) throw new Error(`Resource "${id}" requires an explicit tenancy policy`)
      const policy = parsed.data
      if (
        policy.mode === 'tenant' &&
        resource
          .decorate()
          .properties.some((property) => property.custom().uploadProviderId !== undefined)
      ) {
        throw new Error(`Resource "${id}" configures uploads without tenant-aware storage`)
      }
      if (id === rolesResourceId && policy.mode !== 'platform') {
        throw new Error(`Role definitions resource "${id}" requires platform tenancy`)
      }
      if (policy.mode === 'tenant' && !resource.supportsTenantIsolation(policy.field)) {
        throw new Error(`Resource "${id}" cannot enforce tenancy on "${policy.field}"`)
      }
      return policy
    })
    for (const [index, resource] of resources.entries()) {
      const policy = policies[index]!
      this.policies.set(resource.decorate().id, policy)
      resource.configureTenancy(policy)
    }
  }

  /** Authenticate the organization selection against the host's authoritative membership source. */
  async resolve(
    identity: CurrentAdmin | undefined,
    requestedId?: string,
    recheck = false,
  ): Promise<CurrentAdmin> {
    const tenancy = this.options
    if (!identity?.id) throw new ForbiddenError()
    const existing = this.tenants.get(identity)
    let selected = requestedId ?? existing?.context.tenantId
    if (existing && selected !== existing.context.tenantId) throw new ForbiddenError()
    if (existing && !recheck) return identity
    if (selected !== undefined && !tenantIdZ.safeParse(selected).success) throw new ForbiddenError()
    const original = existing?.identity ?? identity
    if (original.apiKey != null) {
      const bound = await tenancy.resolveApiKeyTenant?.(original)
      if (
        !bound ||
        (selected !== undefined && selected !== bound) ||
        !tenantIdZ.safeParse(bound).success
      ) {
        throw new ForbiddenError()
      }
      selected = bound
    }
    const result = await tenancy.resolve(original, selected)
    const parsed = tenantContextZ.safeParse(result)
    if (!parsed.success || (selected !== undefined && selected !== parsed.data.tenantId)) {
      throw new ForbiddenError()
    }
    const context = Object.freeze(parsed.data)
    const principal = Object.freeze({ ...original, role: context.role })
    this.tenants.set(principal, { context, identity: original })
    return principal
  }
}
