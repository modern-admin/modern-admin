import * as React from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Button, Skeleton, cn } from '@modern-admin/ui'
import { isRecordActionAllowed } from '../action-menu.js'
import { useI18n } from '../i18n.js'
import { useAdminClient } from '../provider.js'
import { Link } from '../router.js'
import type { ListQuery, RecordJSON, ResourceJSON } from '../types.js'

const PAGE_SIZE = 200

export const viewRecordsKey = (resourceId: string): readonly unknown[] => [
  'modern-admin',
  resourceId,
  'list',
  'presentation',
]

export function useViewRecords(resourceId: string, query: ListQuery) {
  const client = useAdminClient()
  const result = useInfiniteQuery({
    queryKey: [
      ...viewRecordsKey(resourceId),
      query.presentation,
      query.calendarWindow,
      query.filters,
      query.sortBy,
      query.direction,
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      client.list(resourceId, { ...query, page: pageParam, perPage: PAGE_SIZE }),
    getNextPageParam: (last, _all, page) =>
      last.records.length > 0 && last.meta.page * last.meta.perPage < last.meta.total
        ? page + 1
        : undefined,
  })
  const records = new Map<string, RecordJSON>()
  for (const page of result.data?.pages ?? []) {
    for (const record of page.records) records.set(record.id, record)
  }
  return {
    records: [...records.values()],
    total: result.data?.pages.at(-1)?.meta.total ?? 0,
    pending: result.isPending,
    fetching: result.isFetching,
    error: result.isError,
    hasMore: result.hasNextPage,
    loadMore: result.fetchNextPage,
    retry: result.refetch,
  }
}

export function ViewRecordsFeedback({
  result,
}: {
  result: ReturnType<typeof useViewRecords>
}): React.ReactElement | null {
  const { t } = useI18n()
  if (result.pending) return <Skeleton className="h-20 w-full" aria-label={t('common:loading')} />
  if (result.error) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p role="alert" className="text-sm text-destructive">
          {t('recordViews:loadFailed')}
        </p>
        <Button type="button" size="sm" variant="outline" onClick={() => void result.retry()}>
          {t('transfer:retry')}
        </Button>
      </div>
    )
  }
  if (result.hasMore) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm text-muted-foreground">
          {t('recordViews:loaded', { loaded: result.records.length, total: result.total })}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={result.fetching}
          onClick={() => void result.loadMore()}
        >
          {t('recordViews:loadMore')}
        </Button>
      </div>
    )
  }
  return null
}

export function ViewRecordTitle({
  resource,
  record,
  title = record.title || record.id,
  className,
}: {
  resource: ResourceJSON
  record: RecordJSON
  title?: string
  className?: string
}) {
  const name = isRecordActionAllowed('show', resource, record)
    ? 'show'
    : isRecordActionAllowed('edit', resource, record)
      ? 'edit'
      : null
  return name ? (
    <Link
      className={cn('min-w-0 break-words font-medium hover:underline', className)}
      title={title}
      to={{ name, resourceId: resource.id, recordId: record.id }}
    >
      {title}
    </Link>
  ) : (
    <span className={cn('min-w-0 break-words font-medium', className)} title={title}>
      {title}
    </span>
  )
}
