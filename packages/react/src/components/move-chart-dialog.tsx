// Dialog for moving a chart to a different group.
// Opened from the chart widget's "…" dropdown menu.

import * as React from 'react'
import { FolderPlus } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modern-admin/ui'
import type { ChartGroup } from '@modern-admin/core'
import { useI18n } from '../i18n.js'

export interface MoveChartDialogProps {
  groups: ChartGroup[]
  /** Current group id of the chart being moved. */
  initialGroupId?: string
  onSave(input: { groupId: string }): void
  onClose(): void
  /** Called when the user wants to create a group first (no groups exist). */
  onCreateGroup(): void
}

export function MoveChartDialog({
  groups,
  initialGroupId,
  onSave,
  onClose,
  onCreateGroup,
}: MoveChartDialogProps): React.ReactElement {
  const { t } = useI18n()

  const sorted = React.useMemo(() => [...groups].sort((a, b) => a.order - b.order), [groups])

  // Seed from the chart's current group, or the first group if unset.
  const defaultGroupId = initialGroupId ?? sorted[0]?.id ?? ''
  const [groupId, setGroupId] = React.useState(defaultGroupId)

  const handleSave = (): void => {
    if (!groupId) return
    onSave({ groupId })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent labels={{ close: t('common:close') }} className="w-full max-w-md">
        <DialogHeader>
          <DialogTitle>{t('chart:moveChart')}</DialogTitle>
        </DialogHeader>

        {sorted.length === 0 ? (
          // No groups yet — prompt to create one.
          <div className="space-y-3 py-2">
            <p className="text-sm font-medium">{t('chart:moveNoGroups')}</p>
            <p className="text-sm text-muted-foreground">{t('chart:moveNoGroupsHint')}</p>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                onClose()
                onCreateGroup()
              }}
            >
              <FolderPlus className="size-4 mr-2" />
              {t('chart:addGroup')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 py-1">
            <Label htmlFor="move-group">{t('chart:moveGroup')}</Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger id="move-group" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {sorted.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:cancel')}
          </Button>
          {sorted.length > 0 && (
            <Button onClick={handleSave} disabled={!groupId}>
              {t('chart:moveToGroup')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
