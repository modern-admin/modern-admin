import { NestFactory } from '@nestjs/core'
import {
  MODERN_ADMIN,
  MODERN_ADMIN_OPTIONS,
  type ModernAdminModuleOptions,
} from '@modern-admin/nest'
import type { ModernAdmin } from '@modern-admin/core'
import { AppModule } from './app.module.js'

const app = await NestFactory.createApplicationContext(AppModule, { logger: false })
export const admin = app.get<ModernAdmin>(MODERN_ADMIN)
export const options = app.get<ModernAdminModuleOptions>(MODERN_ADMIN_OPTIONS)
