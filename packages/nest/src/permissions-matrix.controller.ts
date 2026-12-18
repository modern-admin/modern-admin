import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Inject,
  NotFoundException,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger'
import { type ModernAdmin, type BaseResource, type CurrentAdmin } from '@modern-admin/core'
import { z } from 'zod'
import { ModernAdminAuthGuard } from './auth.guard.js'
import { MODERN_ADMIN } from './tokens.js'

const idZ = z.string().min(1).max(512)
const previewZ = z.strictObject({
  roleId: idZ.optional(),
  roleName: idZ,
  resourceId: idZ,
  recordId: idZ.optional(),
  permissions: z.record(z.string(), z.array(z.string())),
})

@ApiTags('Admin / Permissions Matrix')
@ApiCookieAuth('session')
@Controller('admin/api/permissions-matrix')
@UseGuards(ModernAdminAuthGuard)
export class PermissionsMatrixController {
  constructor(@Inject(MODERN_ADMIN) private readonly admin: ModernAdmin) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async catalog(@Query('roleId') roleId: unknown, @Req() req: { currentAdmin: CurrentAdmin }) {
    const parsed = idZ.optional().safeParse(roleId)
    if (!parsed.success) throw new BadRequestException()
    await this.assertRoleEditor(req.currentAdmin, parsed.data)
    return this.admin.resources.map((resource) => {
      const { id, name, actions } = resource.decorate().toJSON()
      return { id, name, actions: actions.map((action) => action.name) }
    })
  }

  @Post('preview')
  async preview(@Body() body: unknown, @Req() req: { currentAdmin: CurrentAdmin }) {
    const parsed = previewZ.safeParse(body)
    if (!parsed.success) throw new BadRequestException()
    const { roleId, roleName, resourceId, recordId, permissions } = parsed.data
    await this.assertRoleEditor(req.currentAdmin, roleId)
    const resource = this.findResource(resourceId)
    if (!recordId)
      return this.admin.previewRolePermissions(
        resource,
        roleId ?? roleName,
        permissions,
        req.currentAdmin,
      )

    const record = await resource.findOne(recordId)
    if (!record || !(await this.admin.canAccess(resourceId, 'show', req.currentAdmin, record))) {
      throw new NotFoundException()
    }
    return this.admin.previewRolePermissions(
      resource,
      roleId ?? roleName,
      permissions,
      req.currentAdmin,
      record,
    )
  }

  private findResource(id: string): BaseResource {
    const resource = this.admin.resources.find((entry) => entry.decorate().id === id)
    if (!resource) throw new NotFoundException()
    return resource
  }

  private async assertRoleEditor(currentAdmin: CurrentAdmin, roleId?: string): Promise<void> {
    const resourceId = this.admin.options.rolesResourceId
    if (!resourceId) throw new NotFoundException()
    const resource = this.findResource(resourceId)
    const property = resource.decorate().getPropertyByKey('permissions')
    const action = roleId ? 'edit' : 'new'
    if (
      !property ||
      property.isDisabled() ||
      !(await property.isAccessible({
        admin: this.admin,
        resource,
        currentAdmin,
        cache: this.admin.cache,
      }))
    )
      throw new ForbiddenException()
    const record = roleId ? await resource.findOne(roleId) : undefined
    if (
      (roleId && !record) ||
      !(await this.admin.canAccess(resourceId, action, currentAdmin, record ?? undefined))
    ) {
      throw new ForbiddenException()
    }
  }
}
