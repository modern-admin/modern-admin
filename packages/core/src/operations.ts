import { z } from 'zod'
import type { BulkEditJob, BulkEditOutcome } from './bulk-edit.js'
import type { DataExportJob } from './data-transfer.js'
import type { FilterMap } from './filter/filter.js'

export const alertRuleInputZ = z.strictObject({
  chartId: z.uuid(),
  direction: z.enum(['above', 'below']),
  threshold: z.number().finite(),
  step: z.enum(['5m', '15m', 'hour', 'day']),
  consecutive: z.number().int().min(1).max(12),
  cooldownMinutes: z.number().int().min(0).max(10080),
  enabled: z.boolean(),
})

export type AlertRuleInput = z.infer<typeof alertRuleInputZ>

export interface AlertRule extends AlertRuleInput {
  id: string
  state: 'waiting' | 'normal' | 'confirming' | 'breached' | 'noData' | 'unavailable'
  value?: number
  checkedAt?: number
}

export interface AlertMetric {
  id: string
  title: string
  resourceId: string
}

type JobBase = { resourceId: string }
export type ActivityJob =
  | (JobBase & DataExportJob & { kind: 'export' })
  | (JobBase & BulkEditJob & { kind: 'bulkEdit' })
  | {
      kind: 'assistant' | 'media'
      id: string
      resourceId?: string
      recordId?: string
      status: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed'
      createdAt: number
      finishedAt?: number
      progress: number | null
    }

type NoticeBase = { id: string; at: number; read: boolean }
export type ActivityNotification =
  | (NoticeBase & { kind: 'job'; job: ActivityJob })
  | (NoticeBase & {
      kind: 'breached' | 'recovered'
      metric: AlertMetric
      value: number
      threshold: number
      filters?: FilterMap
    })

export interface ActivitySnapshot {
  jobs: ActivityJob[]
  notifications: ActivityNotification[]
  canMarkRead: boolean
  partial: boolean
}

export interface AnalyticsAlertsSnapshot {
  metrics: AlertMetric[]
  rules: AlertRule[]
}

export interface ActivityJobReport {
  rows: Array<{ id: string; outcome: BulkEditOutcome }>
}
