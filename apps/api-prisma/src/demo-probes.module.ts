import { Module } from '@nestjs/common'
import { adminSource } from '@modern-admin/app-shared'
import { AdminController, AdminResource, ModernAdminModule } from '@modern-admin/nest'

export const DEMO_PROBES_RESOURCE = 'demoProbes'
export const demoDashboardEnabled = ['1', 'true'].includes(process.env.SEED_DEMO_DASHBOARD ?? '')

@AdminResource({
  source: () => adminSource(DEMO_PROBES_RESOURCE),
  navigation: { icon: 'Activity' },
  analytics: { rollups: { refresh: { backfillDays: 14 } } },
  titleProperty: 'service',
})
class DemoProbesController extends AdminController {}

@Module({ imports: [ModernAdminModule.forFeature([DemoProbesController])] })
export class DemoProbesModule {}
