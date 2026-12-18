import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge,
  Button,
  DialogFooter,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modern-admin/ui'
import { ArrowRight, Check, Download, FileSpreadsheet, Upload } from 'lucide-react'
import {
  CSV_IMPORT_MAX_BYTES,
  CSV_IMPORT_MAX_ROWS,
  CsvParseError,
  exportCsvCell,
  parseCsv,
  type CsvDelimiter,
  type CsvDuplicatePolicy,
  type CsvImportInput,
  type CsvImportIssue,
  type CsvImportRowResult,
} from '@modern-admin/core'
import { confirmGuard } from '../action-guard.js'
import { AdminApiError } from '../client.js'
import { useDialogs } from '../dialogs.js'
import { downloadText, exportFilename } from '../export.js'
import { useI18n } from '../i18n.js'
import { invalidateResourceData } from '../hooks.js'
import { useAdminClient } from '../provider.js'
import type { ResourceJSON } from '../types.js'

import { WorkflowDialogHeader } from './workflow-dialog-header.js'

const delimiters = [
  { value: ',', label: 'transfer:comma' },
  { value: ';', label: 'transfer:semicolon' },
  { value: '\t', label: 'transfer:tab' },
] as const

export function CsvImportDialog({
  resource,
  onClose,
}: {
  resource: ResourceJSON
  onClose(): void
}): React.ReactElement {
  const { t } = useI18n()
  const client = useAdminClient()
  const cache = useQueryClient()
  const dialogs = useDialogs()
  const metadata = useQuery({
    gcTime: 0,
    queryKey: ['modern-admin', 'csv-import', resource.id],
    queryFn: () => client.csvImportOptions!(resource.id),
  })
  const info = metadata.data
  const properties = info?.properties
  const [csv, setCsv] = React.useState('')
  const [fileName, setFileName] = React.useState('')
  const [delimiter, setDelimiter] = React.useState<CsvDelimiter>(',')
  const [duplicates, setDuplicates] = React.useState<CsvDuplicatePolicy>('reject')
  const [manualMapping, setManualMapping] = React.useState<Array<string | null>>()
  const [rows, setRows] = React.useState<CsvImportRowResult[]>([])
  const [retryLines, setRetryLines] = React.useState<CsvImportInput['lines']>()
  const [error, setError] = React.useState<CsvImportIssue>()
  const [busy, setBusy] = React.useState(false)

  const parsed = React.useMemo(() => {
    if (!csv) return null
    try {
      const [header, ...records] = parseCsv(csv, delimiter)
      return header && records.length
        ? { header: header.cells, count: records.length }
        : { line: 1 }
    } catch (error) {
      return { line: error instanceof CsvParseError ? error.line : 1 }
    }
  }, [csv, delimiter])

  const mapping = manualMapping ?? autoMapping(parsed?.header ?? [], resource, properties ?? [])
  const valid = parsed?.header && info && mapping.includes(info.matchBy)
  const ready = rows.flatMap(({ line, status, target }) =>
    status === 'create' || status === 'update' ? [{ line, expected: status, target }] : [],
  )
  const failed = rows.filter((row) => row.status === 'error').length
  const written = rows.filter((row) => row.status === 'created' || row.status === 'updated').length

  function resetReport() {
    setRows([])
    setRetryLines(undefined)
    setError(undefined)
  }

  async function loadFile(file: File | undefined) {
    resetReport()
    setCsv('')
    setFileName(file?.name ?? '')
    setManualMapping(undefined)
    if (!file) return
    if (file.size > CSV_IMPORT_MAX_BYTES) {
      setError({ key: 'transfer:fileTooLarge' })
      return
    }
    setBusy(true)
    try {
      setCsv(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
    } catch {
      setError({ key: 'transfer:invalidCsv', params: { line: 1 } })
    } finally {
      setBusy(false)
    }
  }

  async function run(operation: 'preview' | 'apply', lines?: CsvImportInput['lines']) {
    setError(undefined)
    setBusy(true)
    try {
      if (operation === 'apply') {
        for (const action of resource.actions) {
          if (
            (action.name === 'new' && ready.some((row) => row.expected === 'create')) ||
            (action.name === 'edit' && ready.some((row) => row.expected === 'update'))
          ) {
            if (!(await confirmGuard(action, dialogs))) return
          }
        }
      }
      const result = await client.csvImport!(resource.id, operation, {
        csv,
        delimiter,
        mapping,
        duplicates,
        lines,
      })
      if (operation === 'apply') {
        const outcomes = new Map(result.rows.map((row) => [row.line, row]))
        const report = rows.map((row) => outcomes.get(row.line) ?? row)
        setRows(report)
        setRetryLines(report.filter((row) => row.status === 'error').map(({ line }) => ({ line })))
        invalidateResourceData(cache, resource.id)
      } else {
        const outcomes = new Map(result.rows.map((row) => [row.line, row]))
        setRows(lines ? rows.map((row) => outcomes.get(row.line) ?? row) : result.rows)
      }
    } catch (error) {
      setError(importError(error))
      if (operation === 'apply') {
        // The connection can fail after part of the batch committed.
        setRows([])
        setRetryLines(undefined)
        invalidateResourceData(cache, resource.id)
      }
    } finally {
      setBusy(false)
    }
  }

  function report() {
    const header = [t('transfer:row'), t('transfer:status'), t('transfer:issues')]
    const cells = rows.map((row) => [
      row.line,
      t(`transfer:row.${row.status}`),
      row.issues.map((issue) => issueText(issue)).join(' • '),
    ])
    downloadText(
      exportFilename(`${resource.id}-import`, 'csv'),
      'text/csv',
      [header, ...cells].map((row) => row.map(exportCsvCell).join(',')).join('\r\n'),
    )
  }

  function issueText(issue: CsvImportIssue) {
    const field = resource.properties.find((property) => property.path === issue.field)
    const label = field?.label ?? issue.field
    const text = issue.message ?? t(issue.key, { ...issue.params, ...(label ? { label } : {}) })
    return label ? `${label} · ${text}` : text
  }

  return (
    <>
      <WorkflowDialogHeader icon={Upload} title={t('transfer:import')}>
        {t('transfer:importHint', { count: CSV_IMPORT_MAX_ROWS })}
      </WorkflowDialogHeader>
      <div className="flex max-h-[58dvh] min-w-0 flex-col gap-4 overflow-auto px-1 pb-1">
        <FieldGroup className="gap-3">
          <Field className="relative min-w-0">
            <FieldLabel
              htmlFor="csv-import-file"
              className="flex min-h-20 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-3 hover:bg-muted/60 focus-within:ring-2 focus-within:ring-ring"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-background">
                <FileSpreadsheet className="size-4" aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col items-start gap-0.5">
                <span className="truncate">{t('transfer:file')}</span>
                {fileName && (
                  <span
                    className="max-w-full truncate text-xs font-normal text-muted-foreground"
                    title={fileName}
                  >
                    {fileName}
                  </span>
                )}
              </span>
              <Input
                id="csv-import-file"
                type="file"
                accept=".csv,text/csv"
                aria-label={t('transfer:file')}
                disabled={busy}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                onChange={(event) => void loadFile(event.currentTarget.files?.[0])}
              />
            </FieldLabel>
          </Field>
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <Field>
              <FieldLabel htmlFor="csv-import-delimiter">{t('transfer:delimiter')}</FieldLabel>
              <Select
                value={delimiter}
                disabled={busy}
                onValueChange={(value) => {
                  setDelimiter(value as CsvDelimiter)
                  setManualMapping(undefined)
                  resetReport()
                }}
              >
                <SelectTrigger id="csv-import-delimiter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {delimiters.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {t(label)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            {info && (
              <Field>
                <FieldLabel htmlFor="csv-import-duplicates">{t('transfer:duplicates')}</FieldLabel>
                <Select
                  value={duplicates}
                  disabled={busy}
                  onValueChange={(value) => {
                    setDuplicates(value as CsvDuplicatePolicy)
                    resetReport()
                  }}
                >
                  <SelectTrigger id="csv-import-duplicates">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="reject">{t('transfer:reject')}</SelectItem>
                      <SelectItem value="skip">{t('transfer:skip')}</SelectItem>
                      {info.canUpdate && (
                        <SelectItem value="update">{t('transfer:update')}</SelectItem>
                      )}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            )}
          </div>
          {parsed?.header && info && (
            <>
              <p className="border-t border-border pt-3 text-sm text-muted-foreground">
                {t('transfer:mappingHint', {
                  field:
                    resource.properties.find((property) => property.path === info.matchBy)?.label ??
                    info.matchBy,
                  count: parsed.count,
                })}
              </p>
              <div className="divide-y divide-border rounded-lg border border-border bg-card">
                {parsed.header.map((heading, index) => (
                  <Field
                    key={index}
                    className="grid min-w-0 items-center gap-2 px-2.5 py-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.15fr)]"
                  >
                    <FieldLabel
                      htmlFor={`csv-import-column-${index}`}
                      className="min-w-0 break-words"
                    >
                      {heading || t('transfer:column', { index: index + 1 })}
                    </FieldLabel>
                    <ArrowRight
                      className="hidden size-4 text-muted-foreground sm:block"
                      aria-hidden="true"
                    />
                    <Select
                      value={mapping[index] ?? '__ignore__'}
                      disabled={busy}
                      onValueChange={(value) => {
                        setManualMapping(
                          mapping.map((path, i) =>
                            i === index ? (value === '__ignore__' ? null : value) : path,
                          ),
                        )
                        resetReport()
                      }}
                    >
                      <SelectTrigger className="w-full min-w-0" id={`csv-import-column-${index}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="__ignore__">{t('transfer:ignore')}</SelectItem>
                          {info.properties.map((property) => (
                            <SelectItem
                              key={property.path}
                              value={property.path}
                              disabled={
                                mapping[index] !== property.path && mapping.includes(property.path)
                              }
                            >
                              {resource.properties.find((p) => p.path === property.path)?.label ??
                                property.label}
                              {property.required ? ' *' : ''}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                ))}
              </div>
            </>
          )}
        </FieldGroup>
        {(error || metadata.isError || parsed?.line) && (
          <p role="alert" className="text-sm text-destructive">
            {error
              ? issueText(error)
              : parsed?.line
                ? t('transfer:invalidCsv', { line: parsed.line })
                : t('transfer:importFailed')}
          </p>
        )}
        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-2.5">
              <p role="status" className="text-sm font-medium tabular-nums">
                {t('transfer:report', { ready: ready.length, written, failed })}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={report}>
                <Download data-icon="inline-start" />
                {t('transfer:downloadReport')}
              </Button>
            </div>
            <ul
              aria-label={t('transfer:issues')}
              className="divide-y divide-border rounded-lg border border-border bg-card text-sm"
            >
              {rows.map((row) => (
                <li key={row.line} className="flex flex-col gap-1 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {t('transfer:rowNumber', { line: row.line })}
                    <Badge variant={row.status === 'error' ? 'destructive' : 'secondary'}>
                      {t(`transfer:row.${row.status}`)}
                    </Badge>
                  </div>
                  {row.issues.map((issue, index) => (
                    <p key={index} className="break-words text-muted-foreground">
                      {issueText(issue)}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <DialogFooter className="flex-row flex-wrap justify-end border-t border-border pt-3">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common:close')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!valid || busy || retryLines?.length === 0}
          onClick={() => void run('preview', retryLines)}
        >
          <Check data-icon="inline-start" />
          {t(retryLines ? 'transfer:checkFailed' : 'transfer:check')}
        </Button>
        <Button
          type="button"
          disabled={busy || ready.length === 0}
          onClick={() => void run('apply', ready)}
        >
          <Upload data-icon="inline-start" />
          {t('transfer:apply', { count: ready.length })}
        </Button>
      </DialogFooter>
    </>
  )
}

function autoMapping(
  headers: string[],
  resource: ResourceJSON,
  properties: Array<{ path: string; label: string }>,
) {
  const used = new Set<string>()
  const normalize = (value: string) => value.trim().toLowerCase()
  return headers.map((header) => {
    const name = normalize(header)
    const exact = properties.find(({ path }) => normalize(path) === name)
    const labelMatches = properties.filter(
      ({ path, label }) =>
        normalize(label) === name ||
        normalize(resource.properties.find((p) => p.path === path)?.label ?? '') === name,
    )
    const match = exact ?? (labelMatches.length === 1 ? labelMatches[0] : undefined)
    if (!name || !match || used.has(match.path)) return null
    used.add(match.path)
    return match.path
  })
}

function importError(error: unknown): CsvImportIssue {
  if (error instanceof AdminApiError) {
    if (error.status === 413) return { key: 'transfer:fileTooLarge' }
    try {
      const body = JSON.parse(error.message) as CsvImportIssue
      if (body.key === 'transfer:invalidCsv' || body.key === 'transfer:invalidMapping') return body
    } catch {
      // The response can originate from a proxy.
    }
  }
  return { key: 'transfer:importFailed' }
}
