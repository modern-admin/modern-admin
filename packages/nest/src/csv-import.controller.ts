import type { IncomingMessage } from 'node:http'
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import {
  CSV_IMPORT_MAX_BYTES,
  CSV_IMPORT_MAX_COLUMNS,
  CSV_IMPORT_MAX_ROWS,
  CsvParseError,
  Filter,
  ForbiddenError,
  RecordConflictError,
  ValidationError,
  buildPropertySchema,
  coerceScalar,
  evaluateShowWhen,
  parseCsv,
  type ActionRequest,
  type CurrentAdmin,
  type CsvImportIssue,
  type CsvImportOptionsResponse,
  type CsvImportRowResult,
  type CsvImportTarget,
  type ModernAdmin,
  type PropertyJSON,
  type RecordActionResponse,
} from '@modern-admin/core'
import { z } from 'zod'
import { ModernAdminAuthGuard, TenantEndpoint } from './auth.guard.js'
import { resolveTransferPrincipal, type DataTransferRequest } from './data-transfer.types.js'
import type { ModernAdminModuleOptions } from './module.js'
import { MODERN_ADMIN, MODERN_ADMIN_OPTIONS } from './tokens.js'

const inputZ = z
  .object({
    csv: z.string().max(CSV_IMPORT_MAX_BYTES),
    delimiter: z.enum([',', ';', '\t']),
    mapping: z.array(z.string().max(512).nullable()).max(CSV_IMPORT_MAX_COLUMNS),
    duplicates: z.enum(['reject', 'skip', 'update']),
    lines: z
      .array(
        z.object({
          line: z.number().int().positive(),
          expected: z.enum(['create', 'update']).optional(),
          target: z
            .object({
              recordId: z.string().min(1).max(512),
              version: z.string().max(512).optional(),
            })
            .optional(),
        }),
      )
      .max(CSV_IMPORT_MAX_ROWS)
      .optional(),
  })
  .strict()

type Request = IncomingMessage & DataTransferRequest
const requestType = 'application/vnd.modern-admin.csv+json'
const issue = (key: string, field?: string): CsvImportIssue => ({ key: `transfer:${key}`, field })

@Controller('admin/api/data-transfer/:resourceId/import')
@UseGuards(ModernAdminAuthGuard)
@TenantEndpoint()
export class CsvImportController {
  constructor(
    @Inject(MODERN_ADMIN) private readonly admin: ModernAdmin,
    @Inject(MODERN_ADMIN_OPTIONS) private readonly options: ModernAdminModuleOptions,
  ) {}

  @Get()
  async metadata(
    @Param('resourceId') id: string,
    @Req() req: Request,
  ): Promise<CsvImportOptionsResponse> {
    const { config, create, edit } = await this.access(
      id,
      await resolveTransferPrincipal(this.admin, req),
    )
    const properties = new Map([...create, ...edit].map((property) => [property.path, property]))
    return {
      matchBy: config.matchBy,
      canUpdate: edit.length > 0,
      properties: [...properties.values()].map(({ path, label }) => ({
        path,
        label,
        required: create.some((p) => p.path === path && p.isRequired),
      })),
    }
  }

  @Post('preview')
  preview(@Param('resourceId') id: string, @Req() req: Request) {
    return this.process(id, req, false)
  }

  @Post('apply')
  apply(@Param('resourceId') id: string, @Req() req: Request) {
    return this.process(id, req, true)
  }

  private async access(id: string, principal: CurrentAdmin) {
    const imports = this.options.dataTransfer?.imports ?? {}
    const config = Object.hasOwn(imports, id) ? imports[id] : undefined
    if (!config) throw new NotFoundException()
    if (!(await this.admin.canAccess(id, 'new', principal))) throw new ForbiddenException()
    const resource = this.admin.resourceForPrincipal(id, principal)
    const tenancy = resource.decorate().options.tenancy
    if (tenancy?.mode === 'sharedReadOnly') throw new ForbiddenException()
    const readable = await this.admin.accessiblePropertyPaths(resource, principal)
    const decorator = resource.decorate()
    const writable = (view: 'new' | 'edit') =>
      decorator
        .propertiesForView(view)
        .filter(
          (property) =>
            readable.has(property.path()) &&
            !property.isDisabled() &&
            !property.isId() &&
            property.type() !== 'file' &&
            (tenancy?.mode !== 'tenant' || property.path() !== tenancy.field),
        )
        .map((property) => property.toJSON())
    const create = writable('new')
    const match = create.find((p) => p.path === config.matchBy)
    if (!match || match.isArray || !resource.property(config.matchBy)?.isStored()) {
      throw new ForbiddenException()
    }
    const edit = decorator.getAction('edit') ? writable('edit') : []
    return { resource, config, match, create, edit }
  }

  private async process(
    id: string,
    req: Request,
    apply: boolean,
  ): Promise<{ rows: CsvImportRowResult[] }> {
    const principal = await resolveTransferPrincipal(this.admin, req)
    const { resource, config, match, create, edit } = await this.access(id, principal)
    const body = await readInput(req)
    let parsed
    try {
      parsed = parseCsv(body.csv, body.delimiter)
    } catch (error) {
      if (!(error instanceof CsvParseError)) throw error
      throw new BadRequestException({ key: 'transfer:invalidCsv', params: { line: error.line } })
    }
    const [header, ...rows] = parsed
    const mapped = body.mapping.flatMap((field) => (field === null ? [] : [field]))
    const matchIndex = body.mapping.indexOf(config.matchBy)
    const allowed = new Set([...create, ...edit].map((p) => p.path))
    if (
      !rows.length ||
      header?.cells.length !== body.mapping.length ||
      matchIndex < 0 ||
      new Set(mapped).size !== mapped.length ||
      mapped.some((field) => !allowed.has(field))
    ) {
      throw new BadRequestException({ key: 'transfer:invalidMapping' })
    }
    const selected = body.lines
      ? new Map(body.lines.map((selection) => [selection.line, selection]))
      : null
    const keySchema = buildPropertySchema(match, (key) => key)
    const storedMatch = resource.property(config.matchBy)
    const keys = new Map<string | number, number>()
    const prepared = rows.map((row) => {
      const raw = row.cells[matchIndex]?.trim() ?? ''
      if (!raw) return { ...row, key: null, keyIssue: 'missingKey' }
      const normalized = config.normalizeKey?.(raw) ?? raw
      const parsed = keySchema.safeParse(normalized)
      const key = parsed.success ? parsed.data : null
      const filterKey = typeof key === 'string' ? coerceScalar(key, storedMatch) : key
      if (
        ((typeof key !== 'string' || !key.trim()) && typeof key !== 'number') ||
        !preservesNumbers(normalized, filterKey)
      ) {
        return { ...row, key: null, keyIssue: 'invalidCell' }
      }
      if (row.cells.length === body.mapping.length) keys.set(key, (keys.get(key) ?? 0) + 1)
      return { ...row, key, keyIssue: undefined }
    })
    const results: CsvImportRowResult[] = []
    for (const { line, cells, key, keyIssue } of prepared) {
      if (selected && !selected.has(line)) continue
      const fail = (...issues: CsvImportIssue[]) => results.push({ line, status: 'error', issues })
      const done = (status: CsvImportRowResult['status'], target?: CsvImportTarget) =>
        results.push({ line, status, issues: [], ...(target ? { target } : {}) })
      if (cells.length !== header.cells.length) {
        fail(issue('columnCount'))
        continue
      }
      if (key === null) {
        fail(issue(keyIssue ?? 'invalidCell', config.matchBy))
        continue
      }
      if ((keys.get(key) ?? 0) > 1) {
        fail(issue('duplicateInFile', config.matchBy))
        continue
      }
      try {
        const filter = new Filter({ [config.matchBy]: { operator: 'in', values: [key] } }, resource)
        const matches = await resource.find(filter, { limit: 2 })
        if (matches.length > 1) {
          fail(issue('duplicateRecord', config.matchBy))
          continue
        }
        const existing = matches[0]
        if (existing) {
          if (!(await this.admin.canAccess(id, 'show', principal, existing))) {
            fail(issue('rowUnavailable'))
            continue
          }
          if (body.duplicates === 'skip') {
            done('skipped')
            continue
          }
          if (body.duplicates === 'reject') {
            fail(issue('duplicateRecord', config.matchBy))
            continue
          }
        }
        const operation = existing ? 'update' : 'create'
        const selection = selected?.get(line)
        const expectedTarget = selection?.target
        const target = existing
          ? { recordId: existing.id(), version: existing.toJSON().version }
          : undefined
        if (
          apply &&
          ((selection?.expected && selection.expected !== operation) ||
            expectedTarget?.recordId !== target?.recordId ||
            expectedTarget?.version !== target?.version)
        ) {
          fail(issue('rowChanged'))
          continue
        }
        const properties = existing ? edit : create
        const definitions = new Map(properties.map((p) => [p.path, p]))
        const values: Record<string, unknown> = {}
        const issues: CsvImportIssue[] = []
        for (const [index, path] of body.mapping.entries()) {
          if (path === null || (existing && path === config.matchBy)) continue
          const property = definitions.get(path)
          if (!property) {
            issues.push(issue('fieldUnavailable', path))
            continue
          }
          try {
            values[path] = path === config.matchBy ? key : cellValue(cells[index]!, property)
          } catch {
            issues.push(issue('invalidCell', path))
          }
        }
        const payload: Record<string, unknown> = {}
        const snapshot = { ...(existing?.params ?? {}), ...values }
        for (const property of properties) {
          const path = property.path
          if (
            (!Object.hasOwn(values, path) && (existing || !property.isRequired)) ||
            !evaluateShowWhen(property.showWhen, snapshot)
          )
            continue
          const messages: CsvImportIssue[] = []
          const result = buildPropertySchema(property, (key, params) => {
            messages.push({ field: path, key, params })
            return key
          }).safeParse(values[path])
          if (result.success && preservesNumbers(values[path], result.data))
            payload[path] = result.data
          else issues.push(...(messages.length ? messages : [issue('invalidCell', path)]))
        }
        if (issues.length) {
          fail(...issues)
          continue
        }
        if (existing && !Object.keys(payload).length) {
          if (await this.admin.canAccess(id, 'edit', principal, existing)) done('skipped')
          else fail(issue('rowUnavailable'))
          continue
        }
        const request: ActionRequest = {
          params: {
            resourceId: id,
            action: existing ? 'edit' : 'new',
            ...(existing ? { recordId: String(existing.id()) } : {}),
          },
          method: existing ? 'patch' : 'post',
          payload,
          expectedVersion: apply ? expectedTarget?.version : target?.version,
          meta: { source: 'csv-import' },
        }
        if (!apply) {
          await this.admin.validateAction(request, principal)
          done(operation, target)
          continue
        }
        const result = await this.admin.invoke<RecordActionResponse>(request, principal)
        if (
          !result.record ||
          result.notice?.type === 'error' ||
          Object.keys(result.record.errors).length ||
          result.record.baseError
        ) {
          fail(issue('writeFailed'))
        } else {
          done(existing ? 'updated' : 'created')
        }
      } catch (error) {
        if (error instanceof ForbiddenError) fail(issue('rowUnavailable'))
        else if (error instanceof RecordConflictError) fail(issue('rowChanged'))
        else if (error instanceof ValidationError) {
          const details = Object.entries(error.propertyErrors).filter(([field]) =>
            allowed.has(field),
          )
          fail(
            ...(details.length
              ? details.map(([field, detail]) => ({
                  ...issue('invalidCell', field),
                  message: detail.message,
                }))
              : [issue('writeFailed')]),
          )
        } else fail(issue('writeFailed'))
      }
    }
    return { rows: results }
  }
}

/** Compare decimal values by their digits and scale, without floating-point coercion. */
function decimalForm(raw: string): string | undefined {
  const parts = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?$/i.exec(raw)
  if (!parts) return undefined
  const fraction = parts[3] ?? parts[4] ?? ''
  const digits = ((parts[2] ?? '') + fraction).replace(/^0+/, '')
  if (!digits) return '0'
  const significant = digits.replace(/0+$/, '')
  const scale = Number(parts[5] ?? 0) - fraction.length + digits.length - significant.length
  if (!Number.isSafeInteger(scale)) return undefined
  return `${parts[1] === '-' ? '-' : ''}${significant}e${scale}`
}

function preservesNumbers(raw: unknown, parsed: unknown): boolean {
  if (Array.isArray(raw) && Array.isArray(parsed))
    return (
      raw.length === parsed.length && raw.every((value, i) => preservesNumbers(value, parsed[i]))
    )
  if (typeof parsed !== 'number') return true
  if (!Number.isFinite(parsed) || (Number.isInteger(parsed) && !Number.isSafeInteger(parsed)))
    return false
  if (typeof raw !== 'string') return typeof raw === 'number' && raw === parsed
  const text = raw.trim()
  const decimal = /^0[box]/i.test(text) ? BigInt(text).toString() : text
  return decimalForm(decimal) === decimalForm(String(parsed))
}

function cellValue(raw: string, property: PropertyJSON): unknown {
  if (property.type === 'boolean' && !property.isArray) {
    if (/^(true|1|yes)$/i.test(raw.trim())) return true
    if (/^(false|0|no)$/i.test(raw.trim())) return false
    if (raw.trim() === '' && !property.isRequired) return null
    throw new Error('Invalid boolean')
  }
  if (property.isArray || property.type === 'm2m' || property.type === 'json') {
    const value: unknown = raw.trim() ? JSON.parse(raw) : null
    // Validate the numeric tokens before working with the already-coerced JSON.
    // Quoted values go through the property's schema below.
    for (const [token] of raw.matchAll(/"(?:\\[\s\S]|[^"\\])*"|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)) {
      if (!token.startsWith('"') && !preservesNumbers(token, Number(token)))
        throw new Error('Numeric value loses precision')
    }
    if ((property.isArray || property.type === 'm2m') && value !== null && !Array.isArray(value)) {
      throw new Error('Expected array')
    }
    return value
  }
  return raw
}

async function readInput(req: Request) {
  if (req.headers['content-type']?.split(';')[0] !== requestType) throw new BadRequestException()
  const maxWireBytes = CSV_IMPORT_MAX_BYTES * 2 + 64 * 1024
  if (Number(req.headers['content-length']) > maxWireBytes) throw new PayloadTooLargeException()
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    length += chunk.length
    if (length > maxWireBytes) {
      req.resume()
      throw new PayloadTooLargeException()
    }
    chunks.push(chunk)
  }
  let raw: unknown
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  } catch {
    throw new BadRequestException()
  }
  const parsed = inputZ.safeParse(raw)
  if (!parsed.success) throw new BadRequestException()
  if (Buffer.byteLength(parsed.data.csv) > CSV_IMPORT_MAX_BYTES)
    throw new PayloadTooLargeException()
  return parsed.data
}
