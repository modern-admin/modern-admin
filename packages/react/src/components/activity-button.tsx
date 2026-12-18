import * as React from 'react'
import { useRouter, useRouterState } from '@tanstack/react-router'
import { Badge, Button, Sheet, SheetTrigger } from '@modern-admin/ui'
import { Bell } from 'lucide-react'
import { useI18n } from '../i18n.js'
import type { ActivityTab } from '../router.js'
import { useActivity } from '../use-activity.js'

const ActivityPanel = React.lazy(() =>
  import('./activity-panel.js').then((module) => ({ default: module.ActivityPanel })),
)

export function ActivityButton() {
  const { t } = useI18n()
  const router = useRouter()
  const search = useRouterState({ select: (state) => state.location.searchStr })
  const activity = useActivity()
  if (!activity.supported) return null
  const unread = (activity.data?.notifications ?? []).filter((item) => !item.read).length
  const params = new URLSearchParams(search)
  const tab = params.get('activity')
  const open = tab === 'notifications' || tab === 'jobs' || tab === 'alerts'
  const jobId = tab === 'jobs' ? (params.get('activityJob') ?? undefined) : undefined

  function select(next?: ActivityTab, jobId?: string) {
    const { pathname, search, hash } = router.history.location
    const params = new URLSearchParams(search)
    if (next) params.set('activity', next)
    else params.delete('activity')
    if (jobId) params.set('activityJob', jobId)
    else params.delete('activityJob')
    router.history.replace(pathname + (params.size ? `?${params}` : '') + hash)
  }

  return (
    <Sheet open={open} onOpenChange={(open) => select(open ? 'notifications' : undefined)}>
      <SheetTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="relative"
          aria-label={
            unread ? t('activity:unreadCount', { count: unread }) : t('activity:notifications')
          }
        >
          <Bell />
          {unread > 0 && (
            <Badge
              aria-hidden="true"
              className="absolute -end-1 -top-1 h-4 min-w-4 px-1 text-[10px]"
            >
              {Math.min(99, unread)}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <React.Suspense fallback={null}>
        {open && <ActivityPanel tab={tab} jobId={jobId} select={select} />}
      </React.Suspense>
    </Sheet>
  )
}
