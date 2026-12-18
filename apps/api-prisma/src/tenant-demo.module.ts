import { Module } from '@nestjs/common'
import { PrismaDatabase, PrismaResource } from '@modern-admin/adapter-prisma'
import {
  InMemoryRealtimeBus,
  MemoryCacheProvider,
  uuidv7,
  type ActionRequest,
  type ResourceWithOptions,
  type TenantOptions,
} from '@modern-admin/core'
import { ModernAdminGraphqlModule } from '@modern-admin/graphql'
import { ModernAdminModule } from '@modern-admin/nest'
import { buildBetterAuthProvider } from '@modern-admin/app-shared'
import { setupPrismaSystem } from '@modern-admin/system-prisma'
import { ModernAdminRealtimeModule } from '@modern-admin/realtime'
import { historyPlugin } from '@modern-admin/feature-history'
import { buildPrismaSource } from './admin-sources.js'
import { resolveCurrentAdmin } from './auth.js'
import { prisma } from './db.js'

const realtime = new InMemoryRealtimeBus()
const system = setupPrismaSystem(prisma)

const tenancy: TenantOptions = {
  async list(admin) {
    const memberships = await prisma.demoMembership.findMany({
      where: { userId: admin.id, active: true, organization: { active: true } },
      select: { organization: { select: { id: true, name: true } } },
      orderBy: { organization: { name: 'asc' } },
    })
    return memberships.map(({ organization }) => organization)
  },
  async resolve(admin, requestedId) {
    if (admin.apiKey != null) return null
    const memberships = await prisma.demoMembership.findMany({
      where: {
        userId: admin.id,
        active: true,
        organization: { active: true },
        ...(requestedId === undefined ? {} : { organizationId: requestedId }),
      },
      take: 2,
    })
    const membership = memberships.length === 1 ? memberships[0] : undefined
    return membership
      ? {
          tenantId: membership.organizationId,
          role: membership.role,
          accessVersion: membership.updatedAt.toISOString(),
        }
      : null
  },
}

function tenantResource(model: string, id: string): ResourceWithOptions {
  return {
    resource: buildPrismaSource(model, id)(),
    options: {
      tenancy: { mode: 'tenant', field: 'organizationId' },
      actions: {
        new: {
          before: (request: ActionRequest) => ({
            ...request,
            payload: { ...request.payload, id: uuidv7() },
          }),
        },
      },
    },
  }
}

@Module({
  imports: [
    ModernAdminModule.forRoot({
      global: true,
      adapters: [{ Database: PrismaDatabase, Resource: PrismaResource }],
      auth: buildBetterAuthProvider(),
      tenancy,
      rolesResourceId: 'roles',
      dashboardRoles: ['tenant-editor'],
      savedViewShareRoles: ['tenant-editor'],
      historyRoles: ['tenant-editor', 'tenant-viewer'],
      auditLogRoles: ['tenant-editor', 'tenant-viewer'],
      realtime,
      cache: new MemoryCacheProvider(),
      branding: { companyName: 'Modern Admin' },
      configStore: system.configStore,
      historyStore: system.historyStore,
      logStore: system.logStore,
      plugins: [historyPlugin({ store: system.historyStore })],
      dataTransfer: {
        imports: { tenantAuthors: { matchBy: 'email' } },
        export: { resolveCurrentAdmin },
      },
      analyticsAlerts: { resolveCurrentAdmin },
      resources: [
        {
          resource: buildPrismaSource('MaRole', 'roles')(),
          options: { tenancy: { mode: 'platform' } },
        },
        tenantResource('DemoTenantAuthor', 'tenantAuthors'),
        tenantResource('DemoTenantPost', 'tenantPosts'),
      ],
    }),
    ModernAdminGraphqlModule.forRoot({ subscriptions: { bus: realtime } }),
    ModernAdminRealtimeModule.forRoot({ bus: realtime }),
  ],
})
export class TenantDemoModule {}

export async function seedTenantDemo(): Promise<void> {
  const user = await prisma.maUser.findUniqueOrThrow({
    where: { email: process.env.DEMO_ADMIN_EMAIL ?? 'admin@example.com' },
    select: { id: true },
  })
  await prisma.$transaction(async (tx) => {
    for (const [id, actions] of [
      ['tenant-editor', ['*']],
      ['tenant-viewer', ['list', 'show', 'search', 'values']],
    ] as const) {
      await tx.maRole.upsert({
        where: { id },
        update: {},
        create: {
          id,
          isBuiltin: true,
          permissions: { tenantAuthors: [...actions], tenantPosts: [...actions] },
        },
      })
    }
    for (const [name, count] of [
      ['Alpha', 3],
      ['Beta', 7],
    ] as const) {
      const organization = await tx.demoOrganization.upsert({
        where: { name },
        update: {},
        create: { id: uuidv7(), name },
      })
      const organizationId = organization.id
      await tx.demoMembership.upsert({
        where: { organizationId_userId: { organizationId, userId: user.id } },
        update: {},
        create: {
          organizationId,
          userId: user.id,
          role: name === 'Alpha' ? 'tenant-editor' : 'tenant-viewer',
        },
      })
      const email = 'author@example.com'
      const author = await tx.demoTenantAuthor.upsert({
        where: { organizationId_email: { organizationId, email } },
        update: {},
        create: { id: uuidv7(), organizationId, name, email },
      })
      if (await tx.demoTenantPost.count({ where: { organizationId } })) continue
      await tx.demoTenantPost.createMany({
        data: Array.from({ length: count }, (_, index) => ({
          id: uuidv7(),
          organizationId,
          authorId: author.id,
          title: `Post ${index + 1}`,
        })),
      })
    }
  })
}
