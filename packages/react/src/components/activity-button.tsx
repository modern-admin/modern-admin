import { Badge, Button } from '@modern-admin/ui'
import { Bell } from 'lucide-react'
import { useI18n } from '../i18n.js'
import { Link } from '../router.js'
import { useActivity } from '../use-activity.js'

export function ActivityButton() {
  const { t } = useI18n()
  const activity = useActivity()
  if (!activity.supported) return null
  const unread = (activity.data?.notifications ?? []).filter((item) => !item.read).length
  return (
    <Button asChild size="icon" variant="ghost" className="relative">
      <Link
        to={{ name: 'activity' }}
        aria-label={
          unread ? t('activity:unreadCount', { count: unread }) : t('activity:notifications')
        }
      >
        <Bell />
        {unread > 0 && (
          <Badge aria-hidden="true" className="absolute -end-1 -top-1 h-4 min-w-4 px-1 text-[10px]">
            {Math.min(99, unread)}
          </Badge>
        )}
      </Link>
    </Button>
  )
}
