import * as React from 'react'
import { A2uiSurface, createBinderlessComponentImplementation } from '@a2ui/react'
import { Catalog, MessageProcessor } from '@a2ui/web_core'
import { CommonSchemas } from '@a2ui/web_core/v1_0'
import { useQuery } from '@tanstack/react-query'
import {
  assistantFields,
  assistantAnswerText,
  assistantAnswerZ,
  validAssistantField,
  type AssistantInput,
  type AssistantBlock,
  type AssistantAnswer,
  type AssistantPresentation,
} from '@modern-admin/core'
import {
  Alert,
  AlertTitle,
  AlertDescription,
  Button,
  Field,
  FieldLabel,
  FieldGroup,
  FieldError,
  Input,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TableHead,
  TableHeader,
  Spinner,
  TimeSeriesChart,
  cn,
} from '@modern-admin/ui'
import {
  CircleCheck,
  Info,
  TriangleAlert,
  Send,
  ClipboardList,
  ChartNoAxesCombined,
  Table2,
  FileText,
  Download,
} from 'lucide-react'
import { downloadText } from '../export.js'
import { useI18n } from '../i18n.js'
import { useAdminClient } from '../provider.js'
import { AssistantDocumentCard } from './ai-assistant-document.js'

interface Props {
  taskId: string
  presentation?: AssistantPresentation
  enabled: boolean
  onReply: (message: string, answer: AssistantAnswer) => void
  onEditDocument: (message: string) => void
}

function Questions({
  input,
  submit,
  enabled,
}: {
  input: AssistantInput
  submit: (values: string[][]) => void
  enabled: boolean
}) {
  const { t } = useI18n()
  const id = React.useId()
  const fields = assistantFields(input)
  const [values, setValues] = React.useState<string[][]>(() => fields.map(() => []))
  const [checked, setChecked] = React.useState(false)
  const trimmed = values.map((list) => list.map((v) => v.trim()).filter(Boolean))
  const text = assistantAnswerText(input, trimmed)
  if (!enabled)
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <ClipboardList className="size-4 shrink-0" />
        {input.title}
      </div>
    )
  return (
    <form
      aria-label={input.title}
      autoComplete="off"
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        if (text) submit(trimmed)
      }}
    >
      {input.kind === 'form' && <h4 className="font-semibold">{input.title}</h4>}
      <FieldGroup className="gap-4">
        {fields.map((field, i) => {
          const fieldId = id + '-' + i
          const update = (v: string[]) =>
            setValues((prev) => prev.map((old, j) => (j === i ? v : old)))
          const invalid = checked && !validAssistantField(field, trimmed[i]!)
          const selection = values[i]!
          const options = field.options?.map((option) => (
            <ToggleGroupItem
              key={option}
              value={option}
              className="h-auto min-h-8 max-w-full whitespace-normal break-words py-1"
            >
              {option}
            </ToggleGroupItem>
          ))
          const attrs = {
            id: fieldId,
            'aria-invalid': invalid,
            'aria-required': field.required,
            'aria-describedby': invalid ? fieldId + '-error' : undefined,
          }
          const toggle = {
            ...attrs,
            variant: 'outline' as const,
            size: 'sm' as const,
            'aria-label': field.label,
            className: 'max-w-full',
          }
          return (
            <Field key={fieldId} invalid={invalid}>
              <FieldLabel htmlFor={fieldId}>
                {field.label}
                {field.required && <span aria-hidden>*</span>}
              </FieldLabel>
              {field.type === 'multi' ? (
                <ToggleGroup {...toggle} type="multiple" value={selection} onValueChange={update}>
                  {options}
                </ToggleGroup>
              ) : field.type === 'select' ? (
                <ToggleGroup
                  {...toggle}
                  type="single"
                  value={selection[0] ?? ''}
                  onValueChange={(v) => update(v ? [v] : [])}
                >
                  {options}
                </ToggleGroup>
              ) : field.type === 'textarea' ? (
                <Textarea
                  {...attrs}
                  value={selection[0] ?? ''}
                  maxLength={1000}
                  rows={3}
                  onChange={(e) => update([e.target.value])}
                />
              ) : (
                <Input
                  {...attrs}
                  type={field.type}
                  step={field.type === 'number' ? 'any' : undefined}
                  value={selection[0] ?? ''}
                  maxLength={1000}
                  onChange={(e) => update([e.target.value])}
                />
              )}
              {invalid && (
                <FieldError id={fieldId + '-error'}>
                  {trimmed[i]!.length
                    ? t('aiAssistant:cards.invalid')
                    : t('validation:required').replace('{label}', field.label)}
                </FieldError>
              )}
            </Field>
          )
        })}
      </FieldGroup>
      {checked && !text && !fields.some((f) => f.required) && (
        <FieldError>{t('aiAssistant:cards.invalid')}</FieldError>
      )}
      <p className="text-xs text-muted-foreground">{t('aiAssistant:cards.privacy')}</p>
      <Button size="sm" type="submit">
        <Send data-icon="inline-start" />
        {t('aiAssistant:cards.submit')}
      </Button>
    </form>
  )
}

function Content({
  block,
}: {
  block: Exclude<AssistantBlock, AssistantInput | { kind: 'document' }>
}) {
  const { t, locale } = useI18n()
  if (block.kind === 'markdown') {
    const size = new Intl.NumberFormat(locale, { style: 'unit', unit: 'byte' }).format(block.bytes)
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <FileText className="size-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <h4 className="font-semibold">
              <bdi>{block.title}</bdi>
            </h4>
            <span className="text-xs text-muted-foreground">{size}</span>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => downloadText(block.title, 'text/markdown', block.content)}
        >
          <Download data-icon="inline-start" />
          {t('common:download')}
          <span className="sr-only">{block.title}</span>
        </Button>
      </div>
    )
  }
  if (block.kind === 'notice') {
    const Icon = { info: Info, success: CircleCheck, warning: TriangleAlert }[block.tone]
    return (
      <Alert variant={block.tone}>
        <Icon />
        <AlertTitle>{block.title}</AlertTitle>
        <AlertDescription>{block.text}</AlertDescription>
      </Alert>
    )
  }
  if (block.kind === 'summary' || block.kind === 'steps') {
    const List = block.kind === 'steps' ? 'ol' : 'ul'
    return (
      <div className="flex flex-col gap-2">
        <h4 className="font-semibold">{block.title}</h4>
        <List
          className={cn(
            'flex flex-col gap-1.5 pl-5 marker:text-muted-foreground',
            block.kind === 'steps' ? 'list-decimal' : 'list-disc',
          )}
        >
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </List>
      </div>
    )
  }
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 17 })
  const source = (
    <span className="text-xs text-muted-foreground">
      {t('aiAssistant:cards.source').replace('{source}', block.source)}
    </span>
  )
  if (block.kind === 'metric')
    return (
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">{block.title}</span>
        <strong className="text-xl tabular-nums">{format.format(block.value)}</strong>
        {source}
      </div>
    )
  const Icon = block.kind === 'chart' ? ChartNoAxesCombined : Table2
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h4 className="flex items-center gap-2 font-semibold">
        <Icon className="size-4 shrink-0" />
        {block.title}
      </h4>
      {block.kind === 'table' ? (
        <div className="max-h-72 overflow-auto">
          <Table aria-label={block.title}>
            <TableHeader>
              <TableRow>
                {block.columns.map((col) => (
                  <TableHead key={col}>{col}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {block.rows.map((row, i) => (
                <TableRow key={i}>
                  {row.map((v, j) => (
                    <TableCell
                      key={j}
                      className="max-w-56 whitespace-normal break-words tabular-nums"
                    >
                      {typeof v === 'boolean'
                        ? t(v ? 'common:yes' : 'common:no')
                        : typeof v === 'number'
                          ? format.format(v)
                          : (v ?? '—')}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <TimeSeriesChart
          height={208}
          locale={locale}
          visualisation={block.style}
          labels={{
            noData: t('chart:noData'),
            showAll: t('dashboard:widget.showAll'),
            hideAll: t('dashboard:widget.hideAll'),
          }}
          series={block.series.map((s, i) => ({
            key: 'y' + i,
            label: s.label,
            points: s.values.map((value, j) => ({ date: String(j).padStart(3, '0'), value })),
          }))}
          tickFormatter={(index) => block.labels[Number(index)]?.slice(0, 16) ?? ''}
          labelFormatter={(index) => block.labels[Number(index)] ?? ''}
          valueFormatter={(n) => format.format(n)}
        />
      )}
      <div className="flex flex-wrap justify-between gap-1">
        {source}
        {block.partial && (
          <span className="text-xs text-muted-foreground">{t('aiAssistant:cards.partial')}</span>
        )}
      </div>
    </div>
  )
}

const CardsContext = React.createContext<{
  blocks: AssistantBlock[]
  enabled: boolean
  taskId: string
  onEditDocument: Props['onEditDocument']
} | null>(null)
const stack = createBinderlessComponentImplementation(
  {
    name: 'AssistantStack',
    schema: CommonSchemas.Checkable.pick({}).extend({ children: CommonSchemas.ChildList }),
  },
  ({ context, buildChild }) => (
    <div className="mt-3 grid grid-cols-2 gap-2 [overflow-wrap:anywhere]">
      {(context.componentModel.properties.children as string[]).map((id) => (
        <React.Fragment key={id}>{buildChild(id)}</React.Fragment>
      ))}
    </div>
  ),
)

function component(name: AssistantBlock['kind']) {
  const interactive = name === 'form' || name === 'choice'
  return createBinderlessComponentImplementation(
    {
      name,
      schema: interactive
        ? CommonSchemas.Checkable.pick({}).extend({ reply: CommonSchemas.Action })
        : CommonSchemas.Checkable.pick({}),
    },
    function Block({ context }) {
      const { blocks, enabled, taskId, onEditDocument } = React.useContext(CardsContext)!
      const node = context.componentModel
      const block = blocks.find((_, index) => node.id === 'block' + index)
      if (!block || block.kind !== name) return null
      // Keep typed values opaque to A2UI expression resolution.
      const submit = (values: string[][]) =>
        void context.dispatchAction({
          event: {
            ...node.properties.reply.event,
            context: { values: JSON.stringify(values) },
          },
        })
      return (
        <section
          className={cn(
            'min-w-0',
            block.kind !== 'metric' && 'col-span-2',
            block.kind !== 'notice' && 'rounded-xl border border-border p-3',
            block.kind === 'metric' && 'bg-muted/40',
          )}
        >
          {block.kind === 'form' || block.kind === 'choice' ? (
            <Questions input={block} enabled={enabled} submit={submit} />
          ) : block.kind === 'document' ? (
            <AssistantDocumentCard
              document={block.document}
              taskId={taskId}
              onEdit={onEditDocument}
            />
          ) : (
            <Content block={block} />
          )}
        </section>
      )
    },
  )
}

const components = [
  stack,
  component('form'),
  component('choice'),
  component('summary'),
  component('steps'),
  component('notice'),
  component('metric'),
  component('chart'),
  component('table'),
  component('markdown'),
]
const catalog = new Catalog(
  'https://modern-admin.dev/a2ui/assistant/v1.json',
  '1.0',
  components,
  [],
)
const documentCatalog = new Catalog(
  'https://modern-admin.dev/a2ui/documents/v1.json',
  '1.0',
  [...components, component('document')],
  [],
)

function buildPresentation(data: AssistantPresentation, taskId: string) {
  const processor = new MessageProcessor([catalog, documentCatalog])
  const errors = processor.processMessagesWithErrors(data.messages)
  const surface = errors.length ? undefined : processor.model.surfacesMap.get(taskId)
  return { data, surface, processor }
}

export default function AssistantCards({
  presentation,
  taskId,
  enabled,
  onReply,
  onEditDocument,
}: Props) {
  const client = useAdminClient()
  const { t } = useI18n()
  const history = useQuery({
    queryKey: ['modern-admin', 'ai-assistant', 'task', taskId],
    queryFn: () => client.getAiAssistantTask(taskId),
    enabled: !presentation,
    retry: false,
  })
  const data = presentation ?? history.data?.output?.presentation
  const [view, setView] = React.useState<ReturnType<typeof buildPresentation>>()
  React.useEffect(() => {
    if (!data) return
    const next = buildPresentation(data, taskId)
    setView(next)
    return () => next.processor.dispose()
  }, [data, taskId])
  React.useEffect(() => {
    if (!enabled || !view?.surface || view.data !== data) return
    const sub = view.surface.onAction.subscribe((action) => {
      if (action.name !== 'reply' || action.surfaceId !== taskId) return
      const input = data.blocks.find((_, index) => action.sourceComponentId === 'block' + index)
      if (
        !input ||
        (input.kind !== 'form' && input.kind !== 'choice') ||
        typeof action.context.values !== 'string'
      )
        return
      const parsed = assistantAnswerZ.safeParse({
        taskId,
        values: JSON.parse(action.context.values),
      })
      if (!parsed.success) return
      const message = assistantAnswerText(input, parsed.data.values)
      if (message) onReply(message, parsed.data)
    })
    return () => sub.unsubscribe()
  }, [enabled, view, data, taskId, onReply])
  if (
    (!presentation && history.isError) ||
    (view && view.data === data && !view.surface) ||
    (!data && history.isSuccess)
  )
    return (
      <Alert variant="destructive">
        <AlertDescription>{t('aiAssistant:cards.error')}</AlertDescription>
      </Alert>
    )
  if (!data || !view?.surface || data !== view.data) return <Spinner />
  return (
    <CardsContext.Provider value={{ blocks: data.blocks, enabled, taskId, onEditDocument }}>
      <A2uiSurface surface={view.surface} />
    </CardsContext.Provider>
  )
}
