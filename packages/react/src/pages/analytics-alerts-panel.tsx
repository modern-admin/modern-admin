import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  alertRuleInputZ,
  type AlertMetric,
  type AlertRule,
  type AlertRuleInput,
} from '@modern-admin/core'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyHeader,
  EmptyTitle,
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
  Spinner,
} from '@modern-admin/ui'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useDialogs } from '../dialogs.js'
import { useCurrentUser, useResources } from '../hooks.js'
import { useI18n } from '../i18n.js'
import { useAdminClient } from '../provider.js'
import { useActivity } from '../use-activity.js'

export function AnalyticsAlertsPanel() {
  const { t, locale } = useI18n()
  const { user, organizationId } = useCurrentUser()
  const client = useAdminClient()
  const dialogs = useDialogs()
  const activity = useActivity()
  const resources = useResources()
  const [dialog, setDialog] = React.useState<{ rule?: AlertRule } | null>(null)
  const [error, setError] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const query = useQuery({
    queryKey: ['modern-admin', 'analytics-alerts', user?.id, organizationId],
    queryFn: () => client.analyticsAlerts!(),
    enabled: Boolean(user && client.analyticsAlerts),
    refetchInterval: 30_000,
    retry: false,
  })
  const metrics = query.data?.metrics ?? []
  const metricLabel = (metric: AlertMetric) =>
    metric.title ||
    resources.find((resource) => resource.id === metric.resourceId)?.name ||
    metric.resourceId

  async function remove(rule: AlertRule) {
    if (
      !(await dialogs.confirm({
        title: t('activity:deleteAlert'),
        description: t('activity:deleteAlertHint'),
      }))
    )
      return
    setDeleting(true)
    setError(false)
    try {
      await client.removeAnalyticsAlert!(rule.id)
      await query.refetch()
    } catch {
      setError(true)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        className="self-start"
        disabled={!client.saveAnalyticsAlert || !metrics.length}
        onClick={() => setDialog({})}
      >
        <Plus data-icon="inline-start" />
        {t('activity:newAlert')}
      </Button>
      {(error || query.isError) && (
        <Alert variant="destructive">
          <AlertDescription>{t('activity:operationError')}</AlertDescription>
        </Alert>
      )}
      {query.isPending && <Spinner aria-label={t('common:loading')} />}
      {query.isSuccess && !metrics.length && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t('activity:noMetrics')}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      {query.isSuccess && metrics.length > 0 && !query.data.rules.length && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t('activity:noAlerts')}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      {query.data?.rules.map((rule) => {
        const metric = metrics.find((chart) => chart.id === rule.chartId)
        const state = rule.enabled ? t(`activity:state.${rule.state}`) : t('activity:paused')
        return (
          <Card key={rule.id}>
            <CardHeader>
              <div className="flex flex-wrap justify-between gap-2">
                <CardTitle className="text-base">
                  {metric ? metricLabel(metric) : t('activity:missingMetric')}
                </CardTitle>
                <Badge
                  variant={rule.enabled && rule.state === 'breached' ? 'destructive' : 'secondary'}
                >
                  {state}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <p>
                {t(`activity:${rule.direction}`, { value: rule.threshold })} ·{' '}
                {t(`activity:step.${rule.step}`)} ·{' '}
                {t('activity:windows', { count: rule.consecutive })}
              </p>
              {rule.checkedAt !== undefined && (
                <p className="text-sm text-muted-foreground">
                  {t('activity:lastWindow', {
                    date: new Date(rule.checkedAt).toLocaleString(locale),
                    value: rule.value ?? t('activity:state.noData'),
                  })}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {client.saveAnalyticsAlert && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!metrics.length}
                    onClick={() => setDialog({ rule })}
                  >
                    <Pencil data-icon="inline-start" />
                    {t('common:edit')}
                  </Button>
                )}
                {client.removeAnalyticsAlert && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={deleting}
                    onClick={() => void remove(rule)}
                  >
                    <Trash2 data-icon="inline-start" />
                    {t('common:delete')}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )
      })}
      {dialog && (
        <AlertEditor
          rule={dialog.rule}
          metrics={metrics}
          metricLabel={metricLabel}
          close={() => setDialog(null)}
          save={async (input) => {
            await client.saveAnalyticsAlert!(input, dialog.rule?.id)
            await Promise.all([query.refetch(), activity.refetch()])
          }}
        />
      )}
    </div>
  )
}

function AlertEditor({
  rule,
  metrics,
  metricLabel,
  close,
  save,
}: {
  rule?: AlertRule
  metrics: AlertMetric[]
  metricLabel: (metric: AlertMetric) => string
  close: () => void
  save: (input: AlertRuleInput) => Promise<void>
}) {
  const { t } = useI18n()
  const id = React.useId()
  const [chartId, setChartId] = React.useState(
    metrics.some((metric) => metric.id === rule?.chartId) ? rule!.chartId : (metrics[0]?.id ?? ''),
  )
  const [direction, setDirection] = React.useState(rule?.direction ?? 'above')
  const [threshold, setThreshold] = React.useState(rule ? String(rule.threshold) : '')
  const [step, setStep] = React.useState(rule?.step ?? 'hour')
  const [consecutive, setConsecutive] = React.useState(String(rule?.consecutive ?? 2))
  const [cooldown, setCooldown] = React.useState(String(rule?.cooldownMinutes ?? 0))
  const [enabled, setEnabled] = React.useState(rule?.enabled ?? true)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState(false)
  const candidate = alertRuleInputZ.safeParse({
    chartId,
    direction,
    threshold: threshold.trim() ? Number(threshold) : NaN,
    step,
    consecutive: Number(consecutive),
    cooldownMinutes: Number(cooldown),
    enabled,
  })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto" labels={{ close: t('common:close') }}>
        <DialogHeader>
          <DialogTitle>{t(rule ? 'activity:editAlert' : 'activity:newAlert')}</DialogTitle>
          <DialogDescription>{t('activity:alertHint')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!candidate.success || saving) return
            setSaving(true)
            setError(false)
            void save(candidate.data)
              .then(close)
              .catch(() => {
                setError(true)
                setSaving(false)
              })
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={id + '-metric'}>{t('activity:metric')}</FieldLabel>
              <Select value={chartId} onValueChange={setChartId}>
                <SelectTrigger id={id + '-metric'}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {metrics.map((metric) => (
                      <SelectItem value={metric.id} key={metric.id}>
                        {metricLabel(metric)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={id + '-direction'}>{t('activity:condition')}</FieldLabel>
                <Select
                  value={direction}
                  onValueChange={(value) => setDirection(value === 'below' ? 'below' : 'above')}
                >
                  <SelectTrigger id={id + '-direction'}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="above">{t('activity:greater')}</SelectItem>
                      <SelectItem value="below">{t('activity:less')}</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor={id + '-threshold'}>{t('activity:threshold')}</FieldLabel>
                <Input
                  id={id + '-threshold'}
                  type="number"
                  step="any"
                  value={threshold}
                  onChange={(event) => setThreshold(event.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={id + '-step'}>{t('activity:windowSize')}</FieldLabel>
                <Select
                  value={step}
                  onValueChange={(value) => setStep(value as AlertRuleInput['step'])}
                >
                  <SelectTrigger id={id + '-step'}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {(['5m', '15m', 'hour', 'day'] as const).map((value) => (
                        <SelectItem key={value} value={value}>
                          {t(`activity:step.${value}`)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor={id + '-consecutive'}>{t('activity:consecutive')}</FieldLabel>
                <Input
                  id={id + '-consecutive'}
                  type="number"
                  min={1}
                  max={12}
                  value={consecutive}
                  onChange={(event) => setConsecutive(event.target.value)}
                  required
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor={id + '-cooldown'}>{t('activity:cooldown')}</FieldLabel>
              <Input
                id={id + '-cooldown'}
                type="number"
                min={0}
                max={10080}
                value={cooldown}
                onChange={(event) => setCooldown(event.target.value)}
                required
              />
            </Field>
            <Field orientation="horizontal">
              <Checkbox
                id={id + '-enabled'}
                checked={enabled}
                onCheckedChange={(value) => setEnabled(value === true)}
              />
              <FieldLabel htmlFor={id + '-enabled'}>{t('activity:enabled')}</FieldLabel>
            </Field>
          </FieldGroup>
          {error && <p role="alert">{t('activity:operationError')}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={close}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" disabled={!candidate.success || saving}>
              {saving && <Spinner data-icon="inline-start" />}
              {t('common:save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
