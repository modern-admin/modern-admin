import { DialogDescription, DialogHeader, DialogTitle } from '@modern-admin/ui'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function WorkflowDialogHeader({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
}) {
  return (
    <DialogHeader className="flex-row items-start gap-3 pr-7 text-start">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <DialogTitle className="leading-snug">{title}</DialogTitle>
        <DialogDescription>{children}</DialogDescription>
      </div>
    </DialogHeader>
  )
}
