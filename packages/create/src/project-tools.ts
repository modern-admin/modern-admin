import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { builtinLocales, I18n } from '@modern-admin/i18n'
import { generate, detectOrm, loadCanonicalPrisma, parsePrismaModels } from './generate.js'
import { frameworkVersions } from './framework-versions.js'

type DependencyFields = 'dependencies' | 'devDependencies' | 'optionalDependencies'
type Manifest = Partial<Record<DependencyFields, Record<string, string>>>
const dependencyFields = ['dependencies', 'devDependencies', 'optionalDependencies'] as const

const terminalLocale = (process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || 'en')
  .split(/[.@]/)[0]!
  .replaceAll('_', '-')
  .toLowerCase()
const language = terminalLocale.split('-')[0]!
const locale =
  builtinLocales.find(({ code }) => code.toLowerCase() === terminalLocale) ??
  builtinLocales.find(({ code }) => code.toLowerCase().split('-')[0] === language)
const i18n = new I18n({
  locales: builtinLocales,
  defaultLocale: locale?.code,
  fallbackLocale: 'en',
})

export function projectMessage(key: string, params?: Record<string, unknown>) {
  return i18n.t(`cli:${key}`, params)
}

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
      if (!value || value.startsWith('-'))
        throw new Error(projectMessage('optionValue', { option: argument }))
      const key = argument === '--cwd' ? 'cwd' : argument === '--config' ? 'config' : 'role'
      options[key] = value
    } else throw new Error(projectMessage('unknownOption', { option: argument }))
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
    throw new Error(projectMessage('invalidName'))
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
      installed.length ? installed.join(', ') : projectMessage('noPackages'),
    )
  } catch {
    report('error', 'packages', projectMessage('manifestUnreadable'))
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
            projectMessage('schemaField', {
              field: `${model.name}.${field}`,
              expected: type,
              actual: fields.get(field) ?? projectMessage('noField'),
            }),
          )
        }
        if (
          model.name === 'MaAccount' &&
          !/@@unique\(\[\s*issuer\s*,\s*accountId\s*\]\s*[,)]/.test(definition)
        ) {
          report('error', 'schema', projectMessage('accountConstraint'))
        }
      }
      if (missing.length)
        report('warning', 'schema', projectMessage('missingModels', { models: missing.join(', ') }))
      else if (diagnostics.length === start) report('ok', 'schema', projectMessage('prismaMatches'))
    } else {
      const result = await generate({ cwd: options.cwd, orm, dryRun: true })
      report(
        result.added.length ? 'warning' : 'ok',
        'schema',
        projectMessage(result.added.length ? 'drizzleMissing' : 'drizzlePresent'),
      )
    }
  } catch {
    report('warning', 'schema', projectMessage('noSchema'))
  }
  if (!options.config) {
    report('warning', 'runtime', projectMessage('configOption'))
    return diagnostics
  }
  try {
    const loaded = (await import(
      pathToFileURL(resolve(options.cwd, options.config)).href
    )) as DoctorProject
    const runtime = loaded.admin
    if (!runtime) {
      report('error', 'resources', projectMessage('exportAdmin'))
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
      ids.join(', ') || projectMessage('noResources'),
    )
    if (roles) {
      const resource = registered.get(roles)
      report(
        resource?.property('permissions') ? 'ok' : 'error',
        'roles',
        projectMessage('roleResource', { resource: roles }),
      )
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
          projectMessage(valid ? 'matrixResolved' : 'matrixInvalid'),
        )
      }
    } else if (options.role) report('error', 'roles', projectMessage('rolesResourceRequired'))
    else report('warning', 'roles', projectMessage('rolesDisabled'))
    const server = loaded.options
    if (server) {
      const config = server.configStore as { compareAndSet?: unknown } | undefined
      report(
        typeof config?.compareAndSet === 'function' ? 'ok' : 'warning',
        'dashboard',
        projectMessage('dashboardStore'),
      )
      if (server.aiAssistant && (!server.aiTaskStore || !config))
        report('error', 'assistant', projectMessage('assistantStore'))
      if (server.mediaGeneration && (!server.aiTaskStore || !config))
        report('error', 'media', projectMessage('mediaStore'))
      const transfer = server.dataTransfer as
        | {
            export?: { resolveCurrentAdmin?: unknown }
            bulkEdit?: { resolveCurrentAdmin?: unknown }
            imports?: Record<string, { matchBy?: unknown }>
          }
        | undefined
      if (transfer?.export && typeof transfer.export.resolveCurrentAdmin !== 'function') {
        report('error', 'data-transfer', projectMessage('exportResolver'))
      }
      if (
        transfer?.bulkEdit &&
        typeof (transfer.bulkEdit.resolveCurrentAdmin ?? transfer.export?.resolveCurrentAdmin) !==
          'function'
      ) {
        report('error', 'data-transfer', projectMessage('bulkEditResolver'))
      }
      for (const [id, rule] of Object.entries(transfer?.imports ?? {})) {
        if (typeof rule.matchBy !== 'string' || !registered.get(id)?.property(rule.matchBy))
          report('error', 'data-transfer', projectMessage('invalidMatchBy', { resource: id }))
      }
    } else report('warning', 'modules', projectMessage('exportOptions'))
  } catch {
    report('error', 'runtime', projectMessage('diagnosticsUnreadable'))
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
      throw new Error(projectMessage('installFailed'))
    }
  }
  return updates
}
