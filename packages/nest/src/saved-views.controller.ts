import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common'
import {
  canAccessRelationPath,
  ResourceNotFoundError,
  ValidationError,
  Filter,
  filterMapZ,
  resolveRelationPath,
  savedViewInputZ,
  uuidv7,
  type CurrentAdmin,
  type ConfigScope,
  type ModernAdmin,
  type SavedView,
  type SavedViewSettings,
  type SavedViewsResponse,
} from '@modern-admin/core'
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger'
import { z } from 'zod'
import { ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import { tenantConfigStore } from './tenant-config.js'
import type { ModernAdminModuleOptions } from './module.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'

const visibilityZ = z.enum(['personal', 'shared'])
const createZ = savedViewInputZ.extend({ visibility: visibilityZ })
const storedViewZ = savedViewInputZ.extend({ ownerId: z.string(), id: z.uuidv7() })
const prefix = 'saved-view:v1:'
type AdminRequest = { currentAdmin: CurrentAdmin }
type StoredView = z.infer<typeof storedViewZ>

@ApiTags('Admin / Saved Views')
@ApiCookieAuth('session')
@Controller('admin/api/saved-views/:resourceId')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
export class SavedViewsController {
  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(MODERN_ADMIN_OPTIONS) private readonly options: ModernAdminModuleOptions,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Param('resourceId') resourceId: string,
    @Req() req: AdminRequest,
  ): Promise<SavedViewsResponse> {
    const { currentAdmin } = req
    const access = await this.settingsAccess(resourceId, currentAdmin)
    const canShare = this.canShare(currentAdmin)
    const personalPrefix = this.personalPrefix(resourceId)
    const [personal, shared] = await Promise.all([
      this.store(currentAdmin).list('user', currentAdmin.id),
      this.store(currentAdmin).list('resource', resourceId),
    ])
    const project = async (
      rows: typeof personal,
      keyPrefix: string,
      visibility: SavedView['visibility'],
    ) =>
      Promise.all(
        rows
          .filter((row) => row.key.startsWith(keyPrefix))
          .flatMap((row) => {
            const parsed = storedViewZ.safeParse(row.value)
            if (!parsed.success || row.key !== keyPrefix + parsed.data.id) return []
            return [this.project(parsed.data, visibility, currentAdmin, access)]
          }),
      )
    const views = [
      ...(await project(personal, personalPrefix, 'personal')),
      ...(await project(shared, prefix, 'shared')),
    ]
    return { views, canShare }
  }

  @Post()
  async create(
    @Param('resourceId') resourceId: string,
    @Body() body: unknown,
    @Req() req: AdminRequest,
  ) {
    const input = createZ.safeParse(body)
    if (!input.success) throw new BadRequestException()
    const { visibility, ...data } = input.data
    const { currentAdmin } = req
    const access = await this.settingsAccess(resourceId, currentAdmin)
    if (visibility === 'shared' && !this.canShare(currentAdmin)) throw new ForbiddenException()
    const view: StoredView = { ...data, id: uuidv7(), ownerId: currentAdmin.id }
    const result = await this.project(view, visibility, currentAdmin, access)
    if (!result.settings) throw new ForbiddenException()
    await this.store(currentAdmin).set(
      ...this.location(resourceId, currentAdmin, visibility, view.id),
      {
        ...view,
        settings: result.settings,
      },
    )
    return result
  }

  @Put(':visibility/:id')
  async update(
    @Param('resourceId') resourceId: string,
    @Param('visibility') rawVisibility: string,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: AdminRequest,
  ) {
    const input = savedViewInputZ.safeParse(body)
    if (!input.success) throw new BadRequestException()
    const { currentAdmin } = req
    const access = await this.settingsAccess(resourceId, currentAdmin)
    const { view, raw, location, visibility } = await this.ownedView(
      resourceId,
      currentAdmin,
      rawVisibility,
      id,
    )
    const next = { ...view, ...input.data }
    const result = await this.project(next, visibility, currentAdmin, access)
    if (!result.canUpdate || !result.settings) throw new ForbiddenException()
    const store = this.store(currentAdmin)
    if (!store.compareAndSet) throw new ServiceUnavailableException()
    if (!(await store.compareAndSet(...location, raw, { ...next, settings: result.settings }))) {
      throw new ConflictException()
    }
    return result
  }

  @Delete(':visibility/:id')
  @HttpCode(204)
  async delete(
    @Param('resourceId') resourceId: string,
    @Param('visibility') visibility: string,
    @Param('id') id: string,
    @Req() req: AdminRequest,
  ) {
    await this.assertListAccess(resourceId, req.currentAdmin)
    const { location } = await this.ownedView(resourceId, req.currentAdmin, visibility, id)
    const store = this.store(req.currentAdmin)
    await store.delete(...location)
    if ((await store.get(...location)) != null) throw new ServiceUnavailableException()
  }

  private store(principal: CurrentAdmin) {
    const store = this.options.configStore
    if (!store) throw new ServiceUnavailableException()
    return tenantConfigStore(store, this.admin, principal)
  }

  private canShare(admin: CurrentAdmin) {
    return Boolean(
      admin.role && (this.options.savedViewShareRoles ?? ['admin']).includes(admin.role),
    )
  }

  private personalPrefix(resourceId: string) {
    return `${prefix}${encodeURIComponent(resourceId)}:`
  }

  private location(
    resourceId: string,
    admin: CurrentAdmin,
    visibility: SavedView['visibility'],
    id: string,
  ): [ConfigScope, string, string] {
    return visibility === 'shared'
      ? ['resource', resourceId, prefix + id]
      : ['user', admin.id, this.personalPrefix(resourceId) + id]
  }

  private async ownedView(
    resourceId: string,
    admin: CurrentAdmin,
    rawVisibility: string,
    id: string,
  ) {
    const visibility = visibilityZ.safeParse(rawVisibility)
    if (!visibility.success || !z.uuidv7().safeParse(id).success) throw new NotFoundException()
    const location = this.location(resourceId, admin, visibility.data, id)
    const raw = await this.store(admin).get(...location)
    const parsed = storedViewZ.safeParse(raw)
    if (!parsed.success) throw new NotFoundException()
    if (parsed.data.ownerId !== admin.id) throw new ForbiddenException()
    return { view: parsed.data, raw, location, visibility: visibility.data }
  }

  private async assertListAccess(resourceId: string, currentAdmin: CurrentAdmin) {
    if (!(await this.admin.canAccess(resourceId, 'list', currentAdmin)))
      throw new ForbiddenException()
    return this.admin.resourceForPrincipal(resourceId, currentAdmin)
  }

  private async settingsAccess(resourceId: string, currentAdmin: CurrentAdmin) {
    const resource = await this.assertListAccess(resourceId, currentAdmin)
    const context = { resource, admin: this.admin, currentAdmin, cache: this.admin.cache }
    const decorator = resource.decorate()
    const metadata = decorator.toJSON()
    const paths = await this.admin.accessiblePropertyPaths(resource, currentAdmin)
    const listColumns = new Set(metadata.propertyOrder?.list.filter((path) => paths.has(path)))
    const filterPaths = new Set(metadata.propertyOrder?.filter)
    const presentations = decorator.viewsFor(paths)
    const checkedFilters = new Map<string, Promise<boolean>>()

    return async (settings: SavedViewSettings): Promise<SavedViewSettings | null> => {
      const { filters, sortBy, direction, columnOrder, hiddenColumns, presentation, ...rest } =
        settings
      let filter: Filter
      try {
        filter = new Filter(filters, resource, { preserveRelationPaths: true })
      } catch (error) {
        if (error instanceof ValidationError || error instanceof ResourceNotFoundError) return null
        throw error
      }
      const normalized = filterMapZ.safeParse(filter.toJSON())
      if (!normalized.success || (!filter.isVisible() && Object.keys(filters ?? {}).length))
        return null
      for (const path of Object.keys(normalized.data)) {
        if (!checkedFilters.has(path)) {
          checkedFilters.set(
            path,
            (async () => {
              if (!filterPaths.has(path)) return false
              if (!filter.isRelationPath(path)) return paths.has(path)
              try {
                const property = decorator.getPropertyByKey(path)
                if (!property || !(await property.isAccessible(context))) return false
                const entries = resolveRelationPath(resource, path, (id) =>
                  this.admin.findResource(id),
                )
                return await canAccessRelationPath(entries, context)
              } catch (error) {
                if (error instanceof ValidationError || error instanceof ResourceNotFoundError)
                  return false
                throw error
              }
            })(),
          )
        }
        if (!(await checkedFilters.get(path))) return null
      }
      const sortable =
        sortBy && listColumns.has(sortBy) && decorator.getPropertyByKey(sortBy)?.isSortable()
      return {
        ...rest,
        ...(presentation && (presentation === 'table' || presentations?.[presentation])
          ? { presentation }
          : {}),
        ...(Object.keys(normalized.data).length ? { filters: normalized.data } : {}),
        ...(sortable ? { sortBy, direction } : {}),
        columnOrder: [...new Set(columnOrder.filter((path) => listColumns.has(path)))],
        hiddenColumns: [...new Set(hiddenColumns.filter((path) => listColumns.has(path)))],
      }
    }
  }

  private async project(
    view: StoredView,
    visibility: SavedView['visibility'],
    admin: CurrentAdmin,
    access: (settings: SavedViewSettings) => Promise<SavedViewSettings | null>,
  ): Promise<SavedView> {
    return {
      id: view.id,
      name: view.name,
      visibility,
      canManage: view.ownerId === admin.id,
      canUpdate:
        view.ownerId === admin.id &&
        (visibility === 'personal' || this.canShare(admin)) &&
        Boolean(this.store(admin).compareAndSet),
      settings: await access(view.settings),
    }
  }
}
