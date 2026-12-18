import { z } from 'zod'

export const resourcePresentationZ = z.enum(['table', 'kanban', 'calendar'])
export type ResourcePresentation = z.infer<typeof resourcePresentationZ>

const kanbanColumnZ = z.strictObject({
  value: z.union([z.string().max(512), z.number().finite(), z.boolean()]),
  /** Optional i18n key or display label. Defaults to the property's enum label. */
  label: z.string().optional(),
})

export const resourceViewsZ = z.strictObject({
  kanban: z
    .strictObject({
      /** Stored scalar property used to group cards. */
      groupBy: z.string().min(1),
      /** Defaults to the grouping property's available values. */
      columns: z
        .array(kanbanColumnZ)
        .min(1)
        .max(16)
        .refine(
          (columns) => new Set(columns.map(({ value }) => String(value))).size === columns.length,
        )
        .optional(),
      /** Enable changing the grouping property through the normal edit action. */
      allowMove: z.boolean().optional(),
      /** Optional stored text fields displayed on each card. */
      cardTitle: z.string().min(1).optional(),
      cardSubtitle: z.string().min(1).optional(),
    })
    .optional(),
  calendar: z
    .strictObject({
      /** Stored date or datetime property used to place records on the calendar. */
      dateProperty: z.string().min(1),
    })
    .optional(),
})

export type ResourceViews = z.infer<typeof resourceViewsZ>
export type KanbanColumn = z.infer<typeof kanbanColumnZ>

export const calendarWindowZ = z
  .strictObject({
    from: z.iso.datetime(),
    until: z.iso.datetime(),
  })
  .refine(({ from, until }) => {
    const duration = Date.parse(until) - Date.parse(from)
    return duration > 0 && duration <= 32 * 86400_000
  })

export type CalendarWindow = z.infer<typeof calendarWindowZ>
