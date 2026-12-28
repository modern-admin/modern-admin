import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge,
  Button,
  Card,
  CardContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  RichtextRender,
  ScrollArea,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Textarea,
  Spinner,
} from '@modern-admin/ui'
import { Bot, History, MessageSquare, Plus, Send, Settings, X } from 'lucide-react'
import { uuidv7, type AssistantAnswer, type AssistantPresentation } from '@modern-admin/core'
import { useAdminClient } from '../provider.js'
import { useFeatures } from '../hooks.js'
import { useNotify } from '../notify.js'
import { useBasepath, useNavigate } from '../router.js'
import { useI18n } from '../i18n.js'
import type {
  AiAssistantChatHistoryItem,
  AiAssistantChatMessage,
  AiAssistantCitation,
  AiAssistantTask,
  AiUiAction,
} from '../client.js'
import { emitDashboardReload } from '../use-dashboard-charts.js'
import { useDialogs } from '../dialogs.js'
import { MediaGenerationForm } from './media-generation-form.js'

const DashboardReview = React.lazy(() => import('./ai-dashboard-review.js'))
const AssistantCards = React.lazy(() => import('./ai-assistant-cards.js'))

interface ChatItem {
  presentationTaskId?: string
  presentation?: AssistantPresentation
  reviewTaskId?: string
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: AiAssistantCitation[]
}

interface QueuedItem {
  id: string
  content: string
}

const randomId = (): string => uuidv7()

const MAX_QUEUE = 5
const DEFAULT_PANEL_WIDTH = 576
const MIN_PANEL_WIDTH = 400
const PANEL_EDGE_GAP = 48

const messagesFromTask = (
  task: AiAssistantTask,
  fallbackText: string,
  reviews?: AiAssistantChatHistoryItem['reviews'],
  presentations?: AiAssistantChatHistoryItem['presentations'],
): ChatItem[] => {
  const inputMessages = Array.isArray(task.input?.messages)
    ? (task.input.messages as AiAssistantChatMessage[])
    : []
  const items: ChatItem[] = inputMessages.map((message, index) => ({
    id: `${task.id}-input-${index}`,
    role: message.role,
    content: message.content,
    presentationTaskId:
      message.role === 'assistant'
        ? presentations?.find((r) => r.index === index)?.taskId
        : undefined,
    reviewTaskId:
      message.role === 'assistant' ? reviews?.find((r) => r.index === index)?.taskId : undefined,
  }))
  if (task.output) {
    const text = String(task.output.text ?? '').trim()
    items.push({
      id: `task-${task.id}`,
      role: 'assistant',
      content: text || fallbackText,
      presentationTaskId: task.output.presentation ? task.id : undefined,
      presentation: task.output.presentation,
      reviewTaskId: task.output.dashboardReview ? task.id : undefined,
      citations: Array.isArray(task.output.citations) ? task.output.citations : undefined,
    })
  }
  return items
}

export function AiAssistantWidget(): React.ReactElement | null {
  const client = useAdminClient()
  const queryClient = useQueryClient()
  const notify = useNotify()
  const navigate = useNavigate()
  const dialogs = useDialogs()
  const basepath = useBasepath()
  const { locale, t } = useI18n()
  const [open, setOpen] = React.useState(false)
  const [panelWidth, setPanelWidth] = React.useState(DEFAULT_PANEL_WIDTH)
  const [viewportWidth, setViewportWidth] = React.useState(0)
  const panel = React.useRef<HTMLDivElement>(null)
  const panelTrigger = React.useRef<HTMLButtonElement>(null)
  const panelId = React.useId()
  const resizeDrag = React.useRef<{ pointerId: number; x: number; width: number } | null>(null)
  React.useEffect(() => {
    if (!open) return
    const measure = () => setViewportWidth(window.innerWidth)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open])
  const [input, setInput] = React.useState('')
  const composer = React.useRef<HTMLTextAreaElement>(null)
  const [messages, setMessages] = React.useState<ChatItem[]>([])
  const [conversationId, setConversationId] = React.useState(() => randomId())
  const [activeTaskId, setActiveTaskId] = React.useState<string | null>(null)
  const [queue, setQueue] = React.useState<QueuedItem[]>([])
  // A slow enqueue or history fetch may complete after the user switched chats.
  const activeSend = React.useRef<string | null>(null)
  const selection = React.useRef(0)
  const latest = React.useRef<HTMLDivElement>(null)
  const latestId = messages.at(-1)?.id
  React.useEffect(() => {
    if (open && latestId) latest.current?.scrollIntoView({ block: 'start' })
  }, [open, latestId])

  // Capability gate: when the host hasn't wired `aiAssistant` in
  // `ModernAdminModule.forRoot`, the `/admin/api/ai-assistant/*`
  // controllers aren't even registered — issuing the settings query would
  // 404 every page load. Skip the query, the widget, and the chat sheet
  // entirely in that case.
  const features = useFeatures()
  const aiAvailable = features.aiAssistant

  const settings = useQuery({
    queryKey: ['modern-admin', 'ai-assistant', 'settings'],
    queryFn: () => client.getAiAssistantSettings(),
    enabled: aiAvailable,
  })

  const chat = useMutation({
    mutationFn: async (input: {
      requestId: string
      conversationId: string
      messages: AiAssistantChatMessage[]
      answer?: AssistantAnswer
    }) => {
      // Strip the admin's basepath so the backend receives a basepath-relative
      // path (e.g. `/resources/posts/123`, not `/admin/resources/posts/123`) —
      // the grounding prompt matches against the relative `/resources/...` form.
      // Boundary-aware: only strip a full segment match so basepath `/admin`
      // never mangles an unrelated path like `/administrators`.
      let pathname = typeof window !== 'undefined' ? window.location.pathname : undefined
      if (pathname && basepath) {
        if (pathname === basepath) {
          pathname = '/'
        } else if (pathname.startsWith(`${basepath}/`)) {
          pathname = pathname.slice(basepath.length)
        }
      }
      return client.sendAiAssistantChat(
        input.messages,
        input.requestId,
        locale,
        input.conversationId,
        pathname ? { pathname } : undefined,
        input.answer,
      )
    },
    onSuccess: (response, request) => {
      void queryClient.invalidateQueries({ queryKey: ['modern-admin', 'ai-assistant', 'chats'] })
      if (request.requestId !== activeSend.current) return
      activeSend.current = null
      setActiveTaskId(response.taskId)
    },
    onError: (err, request) => {
      if (request.requestId !== activeSend.current) return
      activeSend.current = null
      if (request.answer)
        setMessages((prev) => prev.filter((item) => item.id !== request.requestId))
      notify.error({ message: err instanceof Error ? err.message : String(err) })
    },
  })

  const history = useQuery<AiAssistantChatHistoryItem[]>({
    queryKey: ['modern-admin', 'ai-assistant', 'chats'],
    queryFn: () => client.listAiAssistantChats(),
    enabled:
      aiAvailable &&
      open &&
      settings.data?.enabled &&
      settings.data.canChat &&
      settings.data.configured,
  })

  const task = useQuery<AiAssistantTask>({
    queryKey: ['modern-admin', 'ai-assistant', 'task', activeTaskId],
    queryFn: () => client.getAiAssistantTask(activeTaskId!),
    enabled: !!activeTaskId,
    refetchInterval: (query) => {
      const state = query.state.data?.status
      return state === 'pending' || state === 'running' ? 1200 : false
    },
  })

  React.useEffect(() => {
    if (!activeTaskId) return
    if (task.error) {
      notify.error({ message: task.error.message || t('aiAssistant:taskFailed') })
      setActiveTaskId(null)
      return
    }
    const data = task.data
    if (!data || data.id !== activeTaskId) return
    // Keep a partial-save notice in the conversation, including the context
    // sent to the model for any queued follow-up.
    if (data.status === 'succeeded' || (data.status === 'failed' && data.output?.text)) {
      setMessages((prev) => {
        const alreadyExists = prev.some((item) => item.id === `task-${data.id}`)
        if (alreadyExists) return prev
        const text = String(data.output?.text ?? '').trim()
        return [
          ...prev,
          {
            id: `task-${data.id}`,
            role: 'assistant',
            content: text || t('aiAssistant:noText'),
            presentationTaskId: data.output?.presentation ? data.id : undefined,
            presentation: data.output?.presentation,
            reviewTaskId: data.output?.dashboardReview ? data.id : undefined,
            citations: Array.isArray(data.output?.citations) ? data.output.citations : undefined,
          },
        ]
      })
    }
    if (data.status === 'succeeded') {
      setActiveTaskId(null)
      void queryClient.invalidateQueries({ queryKey: ['modern-admin', 'ai-assistant', 'chats'] })
      const uiActions = Array.isArray(data.output?.uiActions)
        ? (data.output.uiActions as AiUiAction[])
        : []
      for (const action of uiActions) {
        if (action.kind === 'refresh' && action.target === 'dashboard') {
          emitDashboardReload()
          continue
        }
        if (action.kind === 'navigate') {
          setOpen(false)
          navigate(action.route)
          continue
        }
        if (action.kind === 'open-media-generation') {
          setOpen(false)
          void dialogs.open({
            className: 'sm:max-w-4xl',
            render: () => (
              <div className="space-y-4">
                <DialogHeader>
                  <DialogTitle>{t('mediaGeneration:studio.title')}</DialogTitle>
                  <DialogDescription>{t('mediaGeneration:studio.description')}</DialogDescription>
                </DialogHeader>
                <MediaGenerationForm
                  initialPrompt={action.prompt}
                  mediaTypes={[action.mediaType ?? 'image']}
                />
              </div>
            ),
          })
        }
      }
      return
    }
    if (data.status === 'failed' || data.status === 'cancelled') {
      if (
        data.output?.uiActions?.some(
          (action) => action.kind === 'refresh' && action.target === 'dashboard',
        )
      ) {
        emitDashboardReload()
      }
      notify.error({ message: data.error ?? t('aiAssistant:taskFailed') })
      void queryClient.invalidateQueries({ queryKey: ['modern-admin', 'ai-assistant', 'chats'] })
      setActiveTaskId(null)
    }
  }, [activeTaskId, dialogs, navigate, notify, queryClient, task.data, task.error, t])

  // Send a user message immediately (assumes nothing is in flight).
  const sendChat = React.useCallback(
    (content: string, answer?: AssistantAnswer): void => {
      if (
        answer &&
        (activeSend.current ||
          activeTaskId ||
          messages.at(-1)?.presentationTaskId !== answer.taskId)
      )
        return
      const userMsg: ChatItem = { id: randomId(), role: 'user', content }
      selection.current++
      activeSend.current = userMsg.id
      const updated = [...messages, userMsg]
      setMessages(updated)
      chat.mutate({
        requestId: userMsg.id,
        answer,
        conversationId,
        messages: updated.map((m) => ({ role: m.role, content: m.content })),
      })
    },
    [chat, conversationId, messages, activeTaskId],
  )

  const startNewChat = React.useCallback((): void => {
    selection.current++
    activeSend.current = null
    chat.reset()
    setConversationId(randomId())
    setMessages([])
    setInput('')
    setQueue([])
    setActiveTaskId(null)
  }, [chat])

  const selectChat = React.useCallback(
    async (item: AiAssistantChatHistoryItem): Promise<void> => {
      const current = ++selection.current
      try {
        const selected = await client.getAiAssistantTask(item.taskId)
        if (selection.current !== current) return
        activeSend.current = null
        chat.reset()
        setConversationId(item.conversationId)
        setMessages(
          messagesFromTask(selected, t('aiAssistant:noText'), item.reviews, item.presentations),
        )
        setQueue([])
        setInput('')
        setActiveTaskId(
          selected.status === 'pending' || selected.status === 'running' ? selected.id : null,
        )
      } catch (err) {
        if (selection.current !== current) return
        notify.error({ message: err instanceof Error ? err.message : String(err) })
      }
    },
    [chat, client, notify, t],
  )

  // Auto-dequeue: when nothing is in flight and queue has items, send the head.
  React.useEffect(() => {
    if (activeTaskId !== null) return
    if (chat.isPending) return
    const next = queue[0]
    if (!next) return
    setQueue((q) => q.slice(1))
    sendChat(next.content)
  }, [activeTaskId, chat.isPending, queue, sendChat])

  if (!aiAvailable) return null
  if (settings.isLoading) return null
  if (settings.error) return null
  if (!settings.data?.enabled) return null
  if (!settings.data.canChat) return null

  const isProcessing = chat.isPending || activeTaskId != null
  const queueFull = queue.length >= MAX_QUEUE

  const submit = (): void => {
    const text = input.trim()
    if (!text) return
    if (isProcessing) {
      if (queueFull) return
      setQueue((q) => [...q, { id: randomId(), content: text }])
      setInput('')
      return
    }
    setInput('')
    sendChat(text)
  }

  const configured = settings.data.configured
  const isThinking =
    isProcessing || task.data?.status === 'running' || task.data?.status === 'pending'
  const progress = typeof task.data?.progress === 'number' ? task.data.progress : null
  const sendDisabled = input.trim().length === 0 || (isProcessing && queueFull)
  const maxPanelWidth = Math.max(MIN_PANEL_WIDTH, viewportWidth - PANEL_EDGE_GAP)
  const shownPanelWidth = Math.min(panelWidth, maxPanelWidth)
  const resizePanel = (width: number) => {
    setPanelWidth(Math.min(maxPanelWidth, Math.max(MIN_PANEL_WIDTH, Math.round(width))))
  }

  return (
    <div className="fixed bottom-4 right-4 z-40">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            ref={panelTrigger}
            aria-label={t('aiAssistant:fab.label')}
            className={
              'group h-10 min-w-10 max-w-10 rounded-full pl-3 pr-3 shadow-lg ' +
              'justify-end gap-0 overflow-hidden opacity-70 hover:opacity-100 ' +
              'transition-[max-width,padding-left,opacity] duration-200 ease-in-out ' +
              'hover:max-w-36 hover:pl-4'
            }
          >
            <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-medium transition-[max-width,padding-right] duration-200 ease-in-out group-hover:max-w-[5rem] group-hover:pr-2">
              {t('aiAssistant:fab.short')}
            </span>
            <MessageSquare className="size-4 shrink-0" />
          </Button>
        </SheetTrigger>
        <SheetContent
          id={panelId}
          ref={panel}
          hideCloseButton
          onPointerDownOutside={(event) => {
            // Radix can dismiss on a pointer event from the trigger during exit.
            if (event.target instanceof Node && panelTrigger.current?.contains(event.target)) {
              event.preventDefault()
            }
          }}
          className="flex w-full flex-col gap-0 sm:max-w-(--assistant-panel-width)"
          style={
            {
              '--assistant-panel-width': `min(${panelWidth}px, calc(100% - ${PANEL_EDGE_GAP}px))`,
            } as React.CSSProperties
          }
        >
          <SheetHeader className="border-b border-border pb-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <SheetTitle className="flex items-center gap-2">
                  <Bot className="size-5" />
                  {t('aiAssistant:title')}
                </SheetTitle>
                <SheetDescription>{t('aiAssistant:description')}</SheetDescription>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {configured && (
                  <>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t('aiAssistant:history')}
                        >
                          <History className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-72">
                        <DropdownMenuLabel>{t('aiAssistant:history')}</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {history.isLoading && (
                          <DropdownMenuItem disabled>{t('common:loading')}</DropdownMenuItem>
                        )}
                        {!history.isLoading && (history.data?.length ?? 0) === 0 && (
                          <DropdownMenuItem disabled>
                            {t('aiAssistant:history.empty')}
                          </DropdownMenuItem>
                        )}
                        {history.data?.map((item) => (
                          <DropdownMenuItem
                            key={item.conversationId}
                            className="flex-col items-start gap-0 py-2"
                            onSelect={() => {
                              void selectChat(item)
                            }}
                          >
                            <span className="line-clamp-1 w-full text-sm font-medium">
                              {item.title}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {new Intl.DateTimeFormat(locale, {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              }).format(new Date(item.updatedAt))}
                            </span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={startNewChat}
                      aria-label={t('aiAssistant:newChat')}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </>
                )}
                <SheetClose asChild>
                  <Button type="button" variant="ghost" size="icon" aria-label={t('common:close')}>
                    <X className="size-4" />
                  </Button>
                </SheetClose>
              </div>
            </div>
          </SheetHeader>

          {!configured ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
              <div className="space-y-2">
                <div className="text-lg font-semibold">{t('aiAssistant:notConfigured.title')}</div>
                <div className="text-sm text-muted-foreground">
                  {t('aiAssistant:notConfigured.description')}
                </div>
              </div>
              {settings.data.canManage && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setOpen(false)
                    navigate({ name: 'settings', section: 'ai-assistant' })
                  }}
                >
                  <Settings className="size-4" />
                  {t('aiAssistant:notConfigured.openSettings')}
                </Button>
              )}
            </div>
          ) : (
            <>
              <ScrollArea className="min-w-0 flex-1 px-4 py-4 [&_[data-radix-scroll-area-viewport]>div]:block!">
                <div className="space-y-3">
                  {messages.length === 0 && (
                    <Card>
                      <CardContent className="space-y-2 p-4 text-sm text-muted-foreground">
                        <div className="font-medium text-foreground">
                          {t('aiAssistant:tryAsking')}
                        </div>
                        <div>- {t('aiAssistant:tryAsking.example1')}</div>
                        <div>- {t('aiAssistant:tryAsking.example2')}</div>
                        <div>- {t('aiAssistant:tryAsking.example3')}</div>
                      </CardContent>
                    </Card>
                  )}
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      ref={message.id === latestId ? latest : undefined}
                      className={
                        message.role === 'user'
                          ? 'flex justify-end [overflow-wrap:anywhere]'
                          : 'flex justify-start [overflow-wrap:anywhere]'
                      }
                    >
                      <div
                        className={
                          message.role === 'user'
                            ? 'max-w-[85%] rounded-2xl bg-primary px-4 py-3 text-sm text-primary-foreground'
                            : message.reviewTaskId || message.presentationTaskId
                              ? 'min-w-0 w-full rounded-2xl border border-border bg-card p-3 text-sm'
                              : 'max-w-[85%] rounded-2xl border border-border bg-card px-4 py-3 text-sm'
                        }
                      >
                        {message.role === 'assistant' ? (
                          <RichtextRender
                            value={message.content}
                            format="markdown"
                            className="text-sm [&_pre]:overflow-x-auto [&_pre]:text-xs"
                          />
                        ) : (
                          <div className="whitespace-pre-wrap">{message.content}</div>
                        )}
                        {message.presentationTaskId && (
                          <React.Suspense fallback={<Spinner />}>
                            <AssistantCards
                              taskId={message.presentationTaskId}
                              presentation={message.presentation}
                              enabled={
                                message === messages.at(-1) && !isProcessing && !queue.length
                              }
                              onReply={sendChat}
                              onEditDocument={(message) => {
                                setInput((value) => message + (value ? value.trimStart() : ''))
                                composer.current?.focus()
                              }}
                            />
                          </React.Suspense>
                        )}
                        {message.reviewTaskId && (
                          <React.Suspense fallback={<Spinner />}>
                            <DashboardReview taskId={message.reviewTaskId} />
                          </React.Suspense>
                        )}
                        {message.citations && message.citations.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {message.citations.slice(0, 6).map((citation, index) => {
                              const label = `${citation.resourceId}${citation.recordId ? `#${citation.recordId}` : ''}`
                              const key = `${citation.resourceId}-${citation.recordId ?? 'resource'}-${index}`
                              if (citation.recordId) {
                                return (
                                  <button
                                    key={key}
                                    type="button"
                                    className="cursor-pointer"
                                    onClick={() => {
                                      setOpen(false)
                                      navigate({
                                        name: 'show',
                                        resourceId: citation.resourceId,
                                        recordId: citation.recordId!,
                                      })
                                    }}
                                  >
                                    <Badge variant="outline">{label}</Badge>
                                  </button>
                                )
                              }
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  className="cursor-pointer"
                                  onClick={() => {
                                    setOpen(false)
                                    navigate({ name: 'list', resourceId: citation.resourceId })
                                  }}
                                >
                                  <Badge variant="outline">{label}</Badge>
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {isThinking && (
                    <div className="flex justify-start">
                      <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                        <Spinner />
                        {progress != null
                          ? t('aiAssistant:thinkingProgress', { progress })
                          : t('aiAssistant:thinking')}
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>

              <div className="border-t border-border bg-background/95 px-3 py-2">
                {queue.length > 0 && (
                  <div className="mb-2 space-y-1">
                    {queue.map((item, index) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2 rounded-md bg-muted/50 px-2 py-1 text-sm"
                      >
                        <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                          ({index + 1})
                        </span>
                        <span className="flex-1 truncate" title={item.content}>
                          {item.content}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-6 shrink-0"
                          onClick={() => setQueue((q) => q.filter((entry) => entry.id !== item.id))}
                          aria-label={t('aiAssistant:queue.cancel')}
                        >
                          <X className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    submit()
                  }}
                >
                  <div className="flex items-center gap-1">
                    <Textarea
                      ref={composer}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault()
                          submit()
                        }
                      }}
                      rows={1}
                      placeholder={t('aiAssistant:input.placeholder')}
                      aria-label={t('aiAssistant:input.placeholder')}
                      className={
                        'flex-1 max-h-[10rem] min-h-0 resize-none border-0 bg-transparent px-1 py-2 ' +
                        'text-sm shadow-none outline-none [field-sizing:content] ' +
                        'focus-visible:ring-0 focus-visible:ring-offset-0'
                      }
                    />
                    <Button
                      type="submit"
                      disabled={sendDisabled}
                      aria-label={t('aiAssistant:send')}
                      className="size-8 shrink-0 rounded-full p-0"
                    >
                      <Send className="size-4" />
                    </Button>
                  </div>
                  <p className="px-1 pb-1 text-xs text-muted-foreground">
                    {t('aiAssistant:input.hint')}
                  </p>
                </form>
              </div>
            </>
          )}
          <div
            role="separator"
            aria-label={t('aiAssistant:resize')}
            aria-orientation="vertical"
            aria-controls={panelId}
            aria-valuemin={MIN_PANEL_WIDTH}
            aria-valuemax={maxPanelWidth}
            aria-valuenow={shownPanelWidth}
            tabIndex={0}
            className="group absolute inset-y-0 left-0 hidden w-3 cursor-col-resize touch-none select-none items-center justify-center outline-none sm:flex"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0 || !panel.current) return
              event.preventDefault()
              event.currentTarget.setPointerCapture(event.pointerId)
              resizeDrag.current = {
                pointerId: event.pointerId,
                x: event.clientX,
                width: panel.current.getBoundingClientRect().width,
              }
            }}
            onPointerMove={(event) => {
              const drag = resizeDrag.current
              if (drag?.pointerId === event.pointerId)
                resizePanel(drag.width + drag.x - event.clientX)
            }}
            onLostPointerCapture={() => {
              resizeDrag.current = null
            }}
            onKeyDown={(event) => {
              const widths: Record<string, number> = {
                ArrowLeft: shownPanelWidth + 32,
                ArrowRight: shownPanelWidth - 32,
                Home: MIN_PANEL_WIDTH,
                End: maxPanelWidth,
              }
              if (!Object.hasOwn(widths, event.key)) return
              event.preventDefault()
              resizePanel(widths[event.key]!)
            }}
          >
            <span className="h-10 w-0.5 rounded-full bg-border group-hover:bg-ring group-active:bg-ring group-focus-visible:bg-ring" />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
