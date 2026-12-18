import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { generate, detectOrm, loadCanonicalPrisma, parsePrismaModels } from './generate.js'
import { frameworkVersions } from './framework-versions.js'

type DependencyFields = 'dependencies' | 'devDependencies' | 'optionalDependencies'
type Manifest = Partial<Record<DependencyFields, Record<string, string>>>
const dependencyFields = ['dependencies', 'devDependencies', 'optionalDependencies'] as const

export interface ProjectCommandOptions {
  cwd: string
  config?: string
  role?: string
  write?: boolean
  dryRun?: boolean
  json?: boolean
}

export function parseProjectOptions(args: string[]): ProjectCommandOptions {
  const options: ProjectCommandOptions = { cwd: process.cwd() }
  for (let index = 0; index < args.length; index++) {
    const argument = args[index]
    if (argument === '--write') options.write = true
    else if (argument === '--dry-run') options.dryRun = true
    else if (argument === '--json') options.json = true
    else if (argument === '--cwd' || argument === '--config' || argument === '--role') {
      const value = args[++index]
      if (!value || value.startsWith('-')) throw new Error(`${argument} needs a value`)
      const key = argument === '--cwd' ? 'cwd' : argument === '--config' ? 'config' : 'role'
      options[key] = value
    } else throw new Error(`Unknown option: ${argument}`)
  }
  return options
}

export type GeneratorKind = 'resource' | 'feature' | 'action'

export async function generateCode(
  kind: GeneratorKind,
  name: string,
  options: ProjectCommandOptions,
) {
  if (!/^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/.test(name)) {
    throw new Error('Use a lowercase, hyphen-separated name')
  }
  const pascal = name
    .split('-')
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join('')
  const camel = pascal[0]!.toLowerCase() + pascal.slice(1)
  const target = resolve(options.cwd, 'src', kind + 's', `${name}.${kind}.ts`)
  const sources: Record<GeneratorKind, string> = {
    resource: `import type { ResourceWithOptions } from '@modern-admin/core'\n\nexport const ${camel}Resource = (resource: ResourceWithOptions['resource']): ResourceWithOptions => ({\n  resource,\n  options: { id: '${name}' },\n})\n`,
    feature: `import type { FeatureFn } from '@modern-admin/core'\n\nexport const ${camel}Feature: FeatureFn = (options) => ({\n  ...options,\n})\n`,
    action: `import { RecordNotFoundError, type Action, type RecordActionResponse } from '@modern-admin/core'\n\nexport const ${camel}Action: Action<RecordActionResponse> = {\n  name: '${camel}',\n  actionType: 'record',\n  component: null,\n  invalidates: false,\n  handler(request, context) {\n    if (!context.record) {\n      throw new RecordNotFoundError(request.params.recordId ?? '', context.resource.id())\n    }\n    return { record: context.record.toJSON() }\n  },\n}\n`,
  }
  if (!options.dryRun) {
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, sources[kind], { flag: 'wx' })
  }
  return relative(options.cwd, target)
}

interface Diagnostic {
  level: 'ok' | 'warning' | 'error'
  check: string
  message: string
}

interface DoctorProject {
  admin?: {
    options: { rolesResourceId?: string }
    resources: Array<{
      decorate(): { id: string }
      property(path: string): unknown
    }>
    getRolePermissions(role: string): Promise<unknown>
  }
  options?: Record<string, unknown>
}

function prismaFields(model: string) {
  const fields = model.matchAll(/^[ \t]+(\w+)\s+(\w+(?:\?|\[\])?)(?=[ \t]|$)/gm)
  return new Map(Array.from(fields, (match) => [match[1]!, match[2]!]))
}

export async function doctor(options: ProjectCommandOptions): Promise<Diagnostic[]> {
  const diagnostics: Diagnostic[] = []
  const report = (level: Diagnostic['level'], check: string, message: string) =>
    diagnostics.push({ level, check, message })
  try {
    const manifest = JSON.parse(
      await readFile(join(options.cwd, 'package.json'), 'utf8'),
    ) as Manifest
    const dependencies = Object.assign({}, ...dependencyFields.map((field) => manifest[field]))
    const installed = Object.keys(dependencies).filter((name) => name.startsWith('@modern-admin/'))
    report(
      installed.length ? 'ok' : 'warning',
      'packages',
      installed.length ? installed.join(', ') : 'No Modern Admin packages declared',
    )
  } catch {
    report('error', 'packages', 'Could not read package.json')
  }
  try {
    const orm = await detectOrm(options.cwd)
    if (orm === 'prisma') {
      const source = await readFile(join(options.cwd, 'prisma/schema.prisma'), 'utf8')
      const installed = new Map(parsePrismaModels(source).map((model) => [model.name, model.text]))
      const canonical = parsePrismaModels(await loadCanonicalPrisma())
      const missing = canonical
        .filter((model) => !installed.has(model.name))
        .map((model) => model.name)
      const start = diagnostics.length
      for (const model of canonical) {
        const definition = installed.get(model.name)
        if (!definition) continue
        const fields = prismaFields(definition)
        for (const [field, type] of prismaFields(model.text)) {
          if (fields.get(field) === type) continue
          report(
            'error',
            'schema',
            model.name +
              '.' +
              field +
              ' should be ' +
              type +
              '; found ' +
              (fields.get(field) ?? 'no field'),
          )
        }
        if (
          model.name === 'MaAccount' &&
          !/@@unique\(\[\s*issuer\s*,\s*accountId\s*\]\s*[,)]/.test(definition)
        ) {
          report('error', 'schema', 'MaAccount must have the issuer/accountId unique constraint')
        }
      }
      if (missing.length) report('warning', 'schema', 'Missing ' + missing.join(', '))
      else if (diagnostics.length === start)
        report('ok', 'schema', 'Prisma system definitions match')
    } else {
      const result = await generate({ cwd: options.cwd, orm, dryRun: true })
      report(
        result.added.length ? 'warning' : 'ok',
        'schema',
        result.added.length
          ? 'Verify the system table exports are included in the Drizzle schema'
          : 'The Drizzle system schema export is present',
      )
    }
  } catch {
    report('warning', 'schema', 'No supported local schema was detected')
  }
  if (!options.config) {
    report('warning', 'runtime', 'Pass --config to check initialized resources, roles and stores')
    return diagnostics
  }
  try {
    const loaded = (await import(
      pathToFileURL(resolve(options.cwd, options.config)).href
    )) as DoctorProject
    const runtime = loaded.admin
    if (!runtime) {
      report('error', 'resources', 'The diagnostics module must export admin')
      return diagnostics
    }
    const registered = new Map(
      runtime.resources.map((resource) => [resource.decorate().id, resource] as const),
    )
    const ids = [...registered.keys()]
    const roles = runtime.options.rolesResourceId
    report(
      ids.length && ids.length === runtime.resources.length ? 'ok' : 'error',
      'resources',
      ids.join(', ') || 'No resources registered',
    )
    if (roles) {
      const resource = registered.get(roles)
      report(resource?.property('permissions') ? 'ok' : 'error', 'roles', `Role resource ${roles}`)
      if (resource?.property('permissions') && options.role) {
        const matrix = await runtime.getRolePermissions(options.role)
        const valid =
          matrix &&
          typeof matrix === 'object' &&
          !Array.isArray(matrix) &&
          Object.values(matrix).every(
            (grants) => Array.isArray(grants) && grants.every((grant) => typeof grant === 'string'),
          )
        report(
          valid ? 'ok' : 'error',
          'role-matrix',
          valid ? 'Permission matrix resolved' : 'Permission matrix missing or invalid',
        )
      }
    } else if (options.role) report('error', 'roles', 'Set rolesResourceId to check a role matrix')
    else report('warning', 'roles', 'Role matrix is disabled')
    const server = loaded.options
    if (server) {
      const config = server.configStore as { compareAndSet?: unknown } | undefined
      report(
        typeof config?.compareAndSet === 'function' ? 'ok' : 'warning',
        'dashboard',
        'Shared dashboard writes require a config store with compareAndSet',
      )
      if (server.aiAssistant && (!server.aiTaskStore || !config))
        report(
          'error',
          'assistant',
          'The AI assistant requires a task store and a configuration store',
        )
      if (server.mediaGeneration && (!server.aiTaskStore || !config))
        report('error', 'media', 'Configure both task and configuration stores')
      const transfer = server.dataTransfer as
        | {
            export?: { resolveCurrentAdmin?: unknown }
            bulkEdit?: { resolveCurrentAdmin?: unknown }
            imports?: Record<string, { matchBy?: unknown }>
          }
        | undefined
      if (transfer?.export && typeof transfer.export.resolveCurrentAdmin !== 'function') {
        report('error', 'data-transfer', 'Background export requires a principal resolver')
      }
      if (
        transfer?.bulkEdit &&
        typeof (transfer.bulkEdit.resolveCurrentAdmin ?? transfer.export?.resolveCurrentAdmin) !==
          'function'
      ) {
        report('error', 'data-transfer', 'Bulk edit requires a principal resolver')
      }
      for (const [id, rule] of Object.entries(transfer?.imports ?? {})) {
        if (typeof rule.matchBy !== 'string' || !registered.get(id)?.property(rule.matchBy))
          report('error', 'data-transfer', 'CSV import matchBy is invalid on ' + id)
      }
    } else
      report('warning', 'modules', 'Export options alongside admin to check Nest module wiring')
  } catch {
    report('error', 'runtime', 'Could not load or inspect the diagnostics module')
  }
  return diagnostics
}

export async function upgrade(options: ProjectCommandOptions) {
  const file = join(options.cwd, 'package.json')
  const original = await readFile(file, 'utf8')
  const manifest = JSON.parse(original) as Manifest
  const updates: Array<{ name: string; from: string; to: string }> = []
  for (const section of dependencyFields) {
    for (const [name, from] of Object.entries(manifest[section] ?? {})) {
      const version = frameworkVersions[name as keyof typeof frameworkVersions]
      const current = /^[~^]?(\d+\.\d+\.\d+)$/.exec(from)?.[1]
      if (!version || !current || Bun.semver.order(version, current) <= 0) continue
      const to = from[0] === '^' || from[0] === '~' ? from[0] + version : version
      updates.push({ name, from, to })
      manifest[section]![name] = to
    }
  }
  if (options.write && !options.dryRun && updates.length) {
    await writeFile(file, JSON.stringify(manifest, null, 2) + '\n')
    const result = Bun.spawnSync([process.execPath, 'install', '--ignore-scripts'], {
      cwd: options.cwd,
      stdin: 'ignore',
      stdout: 'inherit',
      stderr: 'inherit',
    })
    if (result.exitCode !== 0) {
      await writeFile(file, original)
      throw new Error('Dependency installation failed and package.json was restored')
    }
  }
  return updates
}
