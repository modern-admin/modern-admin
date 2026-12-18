import { z } from 'zod'
import { subdayMillis, type AlertRuleInput } from '@modern-admin/core'

export const alertStateZ = z.object({
  lastWindow: z.number(),
  streak: z.number().int().nonnegative(),
  active: z.boolean(),
  lastNotice: z.number().optional(),
  value: z.number().nullable().optional(),
  failed: z.boolean().optional(),
})
export type AlertState = z.infer<typeof alertStateZ>

export function alertStepMillis(step: AlertRuleInput['step']): number {
  return step === 'day' ? 86_400_000 : subdayMillis(step)!
}

export function evaluateAlertWindow(
  rule: AlertRuleInput,
  previous: AlertState,
  end: number,
  value: number | null,
): { state: AlertState; notice?: 'breached' | 'recovered' } {
  if (end <= previous.lastWindow) return { state: previous }
  const adjacent = end - alertStepMillis(rule.step) === previous.lastWindow
  const state = { ...previous, lastWindow: end, value, failed: false }
  if (value === null) return { state: { ...state, streak: 0 } }

  const outside = rule.direction === 'above' ? value > rule.threshold : value < rule.threshold
  if (!outside) {
    return {
      state: { ...state, streak: 0, active: false, lastNotice: undefined },
      ...(previous.active ? { notice: 'recovered' as const } : {}),
    }
  }

  state.streak = (adjacent ? state.streak : 0) + 1
  const cooldown = rule.cooldownMinutes * 60_000
  const repeat = cooldown > 0 && end - (state.lastNotice ?? end) >= cooldown
  if (state.streak < rule.consecutive || (state.active && !repeat)) return { state }
  return {
    state: { ...state, active: true, lastNotice: end },
    notice: 'breached',
  }
}
