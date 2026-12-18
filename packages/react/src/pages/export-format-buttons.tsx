import { Button, cn } from '@modern-admin/ui'
import { ArrowDownToLine, FileJson, FileSpreadsheet } from 'lucide-react'
import type { ExportFormat } from '../export.js'
import { useI18n } from '../i18n.js'

const formats = [
  {
    id: 'csv',
    icon: FileSpreadsheet,
    label: 'CSV',
    hint: 'export:csvHint',
    tone: 'bg-success/10 text-success',
  },
  {
    id: 'json',
    icon: FileJson,
    label: 'JSON',
    hint: 'export:jsonHint',
    tone: 'bg-info/10 text-info',
  },
] as const

export function ExportFormatButtons({
  disabled,
  onSelect,
}: {
  disabled: boolean
  onSelect(format: ExportFormat): void
}) {
  const { t } = useI18n()
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {formats.map(({ id, icon: Icon, label, hint, tone }) => (
        <Button
          key={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={label}
          onClick={() => onSelect(id)}
          className="h-auto min-w-0 justify-start gap-3 whitespace-normal rounded-lg px-3 py-3 text-start"
        >
          <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-md', tone)}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-semibold">{label}</span>
            <span className="text-xs font-normal text-muted-foreground">{t(hint)}</span>
          </span>
          <ArrowDownToLine className="hidden text-muted-foreground sm:block" aria-hidden="true" />
        </Button>
      ))}
    </div>
  )
}
