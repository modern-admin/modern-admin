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
  const email = 'demo-viewer@example.com'
  if (await prisma.maUser.findUnique({ where: { email }, select: { id: true } })) return
  const api = auth.api as unknown as {
    createUser(args: {
      body: { email: string; password: string; name: string; role: string }
    }): Promise<unknown>
  }
  await api.createUser({
    body: { email, password: 'viewer12345', name: 'Demo Viewer', role: 'viewer' },
  })
}
