import { Module } from '@nestjs/common'
import { adminSource } from '@modern-admin/app-shared'
import { uuidv7 } from '@modern-admin/core'
import { LocalUploadProvider, uploadFeature } from '@modern-admin/feature-upload'
import {
  AdminController,
  AdminResource,
  Before,
  ModernAdminModule,
  type AdminActionContext,
} from '@modern-admin/nest'
import { auth } from './auth.js'
import { prisma } from './db.js'

export const DEMO_LIFECYCLE_RESOURCE = 'demoLifecycle'
export const demoLifecycleEnabled = process.env.SEED_DEMO_LIFECYCLE === '1'
// Keep the role stable across seed runs.
const DEMO_EDITOR_ROLE_ID = '01a289d8-2056-78d7-afed-7eb1f6a9cf24'
const DEMO_EDITOR_EMAIL = 'demo-editor@example.com'

@AdminResource({
  source: () => adminSource(DEMO_LIFECYCLE_RESOURCE),
  navigation: { icon: 'FileText' },
  titleProperty: 'title',
  optimisticLock: { field: 'revision' },
  recycleBin: { field: 'deletedAt' },
  listProperties: ['title', 'notes'],
  properties: { id: { isVisible: false }, notes: { type: 'textarea' } },
  features: [
    uploadFeature({
      properties: {
        attachment: {
          provider: new LocalUploadProvider({
            uploadDir: './uploads',
            baseUrl: `http://localhost:${process.env.API_PORT ?? 3001}/uploads`,
          }),
          mimeTypes: ['image/*', 'application/pdf', 'text/plain'],
        },
      },
    }),
  ],
})
class DemoLifecycleController extends AdminController {
  @Before('new')
  assignId(ctx: AdminActionContext): void {
    ctx.payload.id = uuidv7()
  }
}

@Module({ imports: [ModernAdminModule.forFeature([DemoLifecycleController])] })
export class DemoLifecycleModule {}

export async function seedDemoLifecycle() {
  if (!demoLifecycleEnabled) return
  for (const [title, notes, deletedAt] of [
    ['Concurrent editing', 'Open this record in two tabs, edit the notes and save each tab.', null],
    ['Archived example', 'Restore this record from the recycle bin.', new Date()],
  ] as const) {
    await prisma.demoLifecycleRecord.upsert({
      where: { title },
      update: {},
      create: { id: uuidv7(), title, notes, deletedAt },
    })
  }
  const legacyEditor = await prisma.maRole.findUnique({ where: { id: 'demo-editor' } })
  await prisma.maRole.upsert({
    where: { id: DEMO_EDITOR_ROLE_ID },
    update: {},
    create: {
      id: DEMO_EDITOR_ROLE_ID,
      description:
        legacyEditor?.description ?? 'Can edit customers and lifecycle records in the demo.',
      permissions: legacyEditor?.permissions ?? {
        customers: ['list', 'show', 'search', 'values', 'new', 'edit'],
        [DEMO_LIFECYCLE_RESOURCE]: ['list', 'show', 'new', 'edit'],
      },
    },
  })
  await prisma.maUser.updateMany({
    where: { email: DEMO_EDITOR_EMAIL, role: 'demo-editor' },
    data: { role: DEMO_EDITOR_ROLE_ID },
  })
  const api = auth.api as unknown as {
    createUser(args: {
      body: { email: string; password: string; name: string; role: string }
    }): Promise<unknown>
  }
  for (const body of [
    {
      email: 'demo-viewer@example.com',
      password: 'viewer12345',
      name: 'Demo Viewer',
      role: 'viewer',
    },
    {
      email: DEMO_EDITOR_EMAIL,
      password: 'editor12345',
      name: 'Demo Editor',
      role: DEMO_EDITOR_ROLE_ID,
    },
  ]) {
    if (await prisma.maUser.findUnique({ where: { email: body.email }, select: { id: true } }))
      continue
    await api.createUser({ body })
  }
}
