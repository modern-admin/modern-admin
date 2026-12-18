import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
  Headers,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import { ApiConflictResponse, ApiCookieAuth, ApiHeader, ApiTags } from '@nestjs/swagger'
import {
  ForbiddenError,
  ActionNotFoundError,
  RecordNotFoundError,
  RecordConflictError,
  ResourceNotFoundError,
  ValidationError,
  type ActionRequest,
  type ActionResponse,
  type ModernAdmin,
} from '@modern-admin/core'
import { MODERN_ADMIN } from './tokens.js'
import { AllowApiKey, ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import { ModernAdminCacheInterceptor } from './cache.interceptor.js'
import { NoHttpCache } from './no-http-cache.js'
import { wantsRevalidation } from './revalidate.js'
import { bulkBodyZ, createBodyZ, listQueryZ, updateBodyZ } from './dto.js'

interface AdminRequest {
  currentAdmin?: { id: string; [key: string]: unknown }
  [key: string]: unknown
}

/**
 * Single dynamic controller wired against `ModernAdmin.invoke()`. Routes mirror
 * the AdminJS REST shape so the React client can be ported with minimal
 * adjustments. Each handler maps an HTTP request to an ActionRequest and
 * funnels it through `admin.invoke()`, sharing hook/auth semantics with
 * GraphQL/WS transports.
 */
@ApiTags('Admin / Resources')
@ApiCookieAuth('session')
@Controller('admin/api/resources/:resourceId')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
// Bound here rather than as an APP_INTERCEPTOR: the cache keys off a
// `:resourceId` route param, so a global binding only ever added `x-cache`
// noise to the host app's own routes — and captured any of them that happened
// to use the same param name.
@UseInterceptors(ModernAdminCacheInterceptor)
export class ResourceController {
  constructor(@Inject(MODERN_ADMIN) private readonly admin: ModernAdmin) {}

  @AllowApiKey()
  @Get('actions/list')
  async list(
    @Param('resourceId') resourceId: string,
    @Query() rawQuery: Record<string, unknown>,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    const query = listQueryZ.parse(rawQuery)
    return this.run(
      {
        params: { resourceId, action: 'list' },
        method: 'get',
        query,
        // `Cache-Control: no-cache` (the UI's refresh button) — read past
        // the action cache and drop the resource's cached scopes if the
        // rows moved behind our back.
        ...(wantsRevalidation(req.headers) ? { refresh: true } : {}),
      },
      req,
    )
  }

  @AllowApiKey()
  @Get('records/:recordId/actions/show')
  async show(
    @Param('resourceId') resourceId: string,
    @Param('recordId') recordId: string,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    return this.run(
      {
        params: { resourceId, recordId, action: 'show' },
        method: 'get',
        ...(wantsRevalidation(req.headers) ? { refresh: true } : {}),
      },
      req,
    )
  }

  @AllowApiKey()
  @Post('actions/new')
  async create(
    @Param('resourceId') resourceId: string,
    @Body() body: Record<string, unknown>,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    const payload = createBodyZ.parse(body)
    return this.run({ params: { resourceId, action: 'new' }, method: 'post', payload }, req)
  }

  @AllowApiKey()
  @Patch('records/:recordId/actions/edit')
  @ApiHeader({
    name: 'If-Match',
    required: false,
    description: 'Quoted record version. Required for resources with optimistic locking.',
  })
  @ApiConflictResponse({ description: 'Record version is missing or stale.' })
  async edit(
    @Param('resourceId') resourceId: string,
    @Param('recordId') recordId: string,
    @Body() body: Record<string, unknown>,
    @Req() req: AdminRequest,
    @Headers('if-match') ifMatch?: string,
  ): Promise<ActionResponse> {
    const version = /^"([^"]*)"$/.exec(ifMatch ?? '')?.[1]
    const payload = updateBodyZ.parse(body)
    return this.run(
      {
        params: { resourceId, recordId, action: 'edit' },
        method: 'patch',
        ...(version !== undefined ? { expectedVersion: version } : {}),
        payload,
      },
      req,
    )
  }

  @AllowApiKey()
  @Delete('records/:recordId/actions/delete')
  async remove(
    @Param('resourceId') resourceId: string,
    @Param('recordId') recordId: string,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    return this.run({ params: { resourceId, recordId, action: 'delete' }, method: 'delete' }, req)
  }

  @AllowApiKey()
  @Post('actions/bulkDelete')
  async bulkDelete(
    @Param('resourceId') resourceId: string,
    @Body() body: Record<string, unknown>,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    const { recordIds } = bulkBodyZ.parse(body)
    return this.run(
      {
        params: { resourceId, action: 'bulkDelete', recordIds: recordIds.join(',') },
        method: 'post',
      },
      req,
    )
  }

  @AllowApiKey()
  @Get('actions/values')
  async values(
    @Param('resourceId') resourceId: string,
    @Query('field') field: string | undefined,
    @Query('search') search: string | undefined,
    @Query('limit') limit: string | undefined,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    return this.run(
      {
        params: { resourceId, action: 'values' },
        method: 'get',
        query: {
          field: field ?? '',
          search: search ?? '',
          ...(limit ? { limit } : {}),
        },
      },
      req,
    )
  }

  @AllowApiKey()
  @Get('actions/search')
  async search(
    @Param('resourceId') resourceId: string,
    @Query('q') q: string | undefined,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    return this.run(
      {
        params: { resourceId, action: 'search', query: q ?? '' },
        method: 'get',
        query: { q },
      },
      req,
    )
  }

  // ── Custom actions ───────────────────────────────────────────────────────
  // These parameterised routes sit AFTER all static routes so Nest's router
  // matches `actions/list`, `actions/new`, `actions/bulkDelete`, `actions/search`
  // as specific handlers first, and only falls through to the wildcard for
  // truly custom action names.

  /**
   * Prime a custom record-scoped action's UI. The handler runs with
   * `method: 'get'`, mirroring AdminJS — components that render a form
   * before submitting use this to fetch their initial data, and handlers
   * branch on `request.method !== 'post'` to skip the mutating path.
   */
  @AllowApiKey()
  @Get('records/:recordId/actions/:action')
  @NoHttpCache()
  async fetchRecordAction(
    @Param('resourceId') resourceId: string,
    @Param('recordId') recordId: string,
    @Param('action') action: string,
    @Query() query: Record<string, unknown>,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    return this.run({ params: { resourceId, recordId, action }, method: 'get', query }, req)
  }

  /** Prime a custom resource- or bulk-scoped action's UI (`method: 'get'`).
   *  For bulk actions pass a comma-separated `recordIds` query param. */
  @AllowApiKey()
  @Get('actions/:action')
  @NoHttpCache()
  async fetchResourceAction(
    @Param('resourceId') resourceId: string,
    @Param('action') action: string,
    @Query() query: Record<string, unknown>,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    const { recordIds, ...rest } = query as { recordIds?: string; [k: string]: unknown }
    return this.run(
      {
        params: { resourceId, action, ...(recordIds ? { recordIds } : {}) },
        method: 'get',
        query: rest,
      },
      req,
    )
  }

  /** Invoke a custom record-scoped action (actionType: 'record'). */
  @AllowApiKey()
  @Post('records/:recordId/actions/:action')
  async invokeRecordAction(
    @Param('resourceId') resourceId: string,
    @Param('recordId') recordId: string,
    @Param('action') action: string,
    @Body() body: Record<string, unknown> | undefined,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    return this.run(
      { params: { resourceId, recordId, action }, method: 'post', payload: body ?? {} },
      req,
    )
  }

  /** Invoke a custom resource- or bulk-scoped action.
   *  For bulk actions pass `{ recordIds: string[] }` in the body. */
  @AllowApiKey()
  @Post('actions/:action')
  async invokeResourceAction(
    @Param('resourceId') resourceId: string,
    @Param('action') action: string,
    @Body() body: Record<string, unknown> | undefined,
    @Req() req: AdminRequest,
  ): Promise<ActionResponse> {
    const { recordIds, ...payload } = (body ?? {}) as { recordIds?: string[]; [k: string]: unknown }
    return this.run(
      {
        params: {
          resourceId,
          action,
          ...(recordIds?.length ? { recordIds: recordIds.join(',') } : {}),
        },
        method: 'post',
        payload,
      },
      req,
    )
  }

  private async run(request: ActionRequest, req: AdminRequest): Promise<ActionResponse> {
    try {
      return await this.admin.invoke(request, req.currentAdmin)
    } catch (err) {
      throw mapAdminError(err)
    }
  }
}

const mapAdminError = (err: unknown): unknown => {
  if (err instanceof RecordConflictError) return new ConflictException('record:versionConflict')
  if (err instanceof ForbiddenError) return new ForbiddenException(err.message)
  if (
    err instanceof ResourceNotFoundError ||
    err instanceof ActionNotFoundError ||
    err instanceof RecordNotFoundError
  ) {
    return new NotFoundException(err.message)
  }
  if (err instanceof ValidationError) {
    return new BadRequestException({
      message: err.message,
      propertyErrors: err.propertyErrors,
      baseError: err.baseError,
    })
  }
  return err
}
