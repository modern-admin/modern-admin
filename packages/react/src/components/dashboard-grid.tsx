import * as React from 'react'
import { GripVertical, MoveDiagonal2 } from 'lucide-react'
import { DASHBOARD_GRID, type ChartDef } from '@modern-admin/core'
import { Button, cn } from '@modern-admin/ui'
import { changeTile, type Tile } from '../dashboard/layout.js'
import { useI18n } from '../i18n.js'

const ROW = 56
const tileTransition =
  'transition-[transform,width,height] duration-200 ease-out motion-reduce:transition-none'

// Keep a single coordinate system from pickup through release. Animating
// layout offsets against an inverse transform can expose the grid origin
// when layout and the compositor present different frames.
function tileRect({ x, y, w, h }: Tile): React.CSSProperties {
  return {
    transform: `translate(${(100 * x) / DASHBOARD_GRID.columns}cqw, ${y * ROW}px)`,
    width: `${(100 * w) / DASHBOARD_GRID.columns}%`,
    height: h * ROW,
  }
}

function translate(x: number, y: number): string {
  return `translate(${x}px, ${y}px)`
}

// Keep the current cell through small pointer tremors at its midpoint.
function snap(pixels: number, step: number, previous: number): number {
  return Math.abs(pixels - previous * step) <= step / 2 + 3 ? previous : Math.round(pixels / step)
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function edgeScroll(position: number, start: number, end: number, edge: number): number {
  if (position < start + edge) return -clamp((start + edge - position) / edge, 0, 1) * 12
  if (position > end - edge) return clamp((position - end + edge) / edge, 0, 1) * 12
  return 0
}

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

interface GridProps {
  charts: ChartDef[]
  tiles: Tile[]
  editing: boolean
  saving: boolean
  onChange(tiles: Tile[]): void
  renderChart(chart: ChartDef, fill: boolean): React.ReactNode
}

export function DashboardGrid({
  charts,
  tiles,
  editing,
  saving,
  onChange,
  renderChart,
}: GridProps): React.ReactElement {
  const { t } = useI18n()
  const viewport = React.useRef<HTMLDivElement>(null)
  const grid = React.useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = React.useState(false)
  // Entering edit mode switches from grid flow to absolute positioning.
  // Start transitions only on interaction to avoid a fly-in from (0, 0).
  const [animated, setAnimated] = React.useState(false)
  const [preview, setPreview] = React.useState<{
    id: string
    initialStyle: React.CSSProperties
    layout: Tile[]
  }>()
  const active = preview?.id
  const [raised, setRaised] = React.useState<string>()
  const drag = React.useRef<{
    pointerId: number
    move(x: number, y: number): void
    stop(mode: 'drop' | 'cancel' | 'dispose'): void
  } | null>(null)

  React.useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setNarrow(entry!.contentRect.width < 720))
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])
  React.useEffect(() => {
    if (!editing) {
      setAnimated(false)
      setPreview(undefined)
      setRaised(undefined)
    }
    return () => drag.current?.stop('dispose')
  }, [editing])
  React.useEffect(() => {
    if (active || !raised) return
    const timeout = window.setTimeout(() => setRaised(undefined), 250)
    return () => window.clearTimeout(timeout)
  }, [active, raised])

  function start(event: React.PointerEvent<HTMLButtonElement>, id: string, resize: boolean): void {
    if (event.button !== 0 || drag.current || saving) return
    const handle = event.currentTarget
    const tile = handle.closest<HTMLElement>('[data-slot=dashboard-tile]')
    const original = tiles.find((item) => item.id === id)
    if (!tile || !original) return
    const source = original
    const dragTile = tile

    const canvas = grid.current!
    const scroller = viewport.current!
    const main = canvas.closest('main') ?? document.documentElement
    const bounds = dragTile.getBoundingClientRect()
    const origin = canvas.getBoundingClientRect()
    // Freeze the rendered position even if a previous snap is still in flight.
    // React keeps these props stable while the pointer writes directly to the
    // element. Grid units replace the pixel values on release, even in-place.
    const initialStyle = {
      transform: translate(bounds.left - origin.left, bounds.top - origin.top),
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
    }
    const offsetX = event.clientX - (resize ? bounds.right : bounds.left)
    const offsetY = event.clientY - (resize ? bounds.bottom : bounds.top)
    let x = event.clientX
    let y = event.clientY
    let lastX = resize ? source.w : source.x
    let lastY = resize ? source.h : source.y
    let layout = tiles
    let frame: number | undefined
    let lastTime = performance.now()

    function update(dropping: boolean): void {
      const canvasBounds = canvas.getBoundingClientRect()
      const column = canvasBounds.width / DASHBOARD_GRID.columns
      const pointerX = x - canvasBounds.left - offsetX
      const pointerY = y - canvasBounds.top - offsetY

      const left = resize
        ? source.x * column
        : clamp(pointerX, 0, (DASHBOARD_GRID.columns - source.w) * column)
      const top = resize ? source.y * ROW : clamp(pointerY, 0, DASHBOARD_GRID.maxY * ROW)
      const width = resize
        ? clamp(pointerX - left, DASHBOARD_GRID.minWidth * column, canvasBounds.width - left)
        : source.w * column
      const height = resize
        ? clamp(pointerY - top, DASHBOARD_GRID.minHeight * ROW, DASHBOARD_GRID.maxHeight * ROW)
        : source.h * ROW

      if (!dropping) {
        if (resize) {
          dragTile.style.width = `${width}px`
          dragTile.style.height = `${height}px`
        } else {
          dragTile.style.transform = translate(left, top)
        }
      }

      const nextX = snap(resize ? width : left, column, lastX)
      const nextY = snap(resize ? height : top, ROW, lastY)
      if (nextX === lastX && nextY === lastY) return
      lastX = nextX
      lastY = nextY
      const dx = nextX - (resize ? source.w : source.x)
      const dy = nextY - (resize ? source.h : source.y)
      // Restoring the original pointer position restores every displaced neighbor.
      layout = dx || dy ? changeTile(tiles, id, resize, dx, dy) : tiles
      if (!dropping) setPreview({ id, initialStyle, layout })
    }

    function schedule(): void {
      if (frame === undefined) frame = requestAnimationFrame(tick)
    }

    function tick(time: number): void {
      frame = undefined
      const elapsed = clamp(time - lastTime, 0, 32) / (1000 / 60)
      lastTime = time
      const { left, right } = scroller.getBoundingClientRect()
      const { top, bottom } = main.getBoundingClientRect()
      const dx = edgeScroll(x, left, right, 24) * elapsed
      const dy = edgeScroll(y, Math.max(top, 0), Math.min(bottom, window.innerHeight), 32) * elapsed
      if (dx) scroller.scrollLeft += dx
      if (dy) main.scrollTop += dy
      update(false)
    }

    const pointerId = event.pointerId
    function cancelOnEscape(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      event.preventDefault()
      drag.current?.stop('cancel')
    }

    handle.setPointerCapture(pointerId)
    setAnimated(true)
    setPreview({ id, initialStyle, layout })
    setRaised(id)
    // A successful edge scroll schedules the next frame, stopping naturally
    // at the boundary. Idle drags need no polling.
    document.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    document.addEventListener('keydown', cancelOnEscape)
    drag.current = {
      pointerId,
      move(nextX, nextY) {
        x = nextX
        y = nextY
        schedule()
      },
      stop(mode) {
        if (frame !== undefined) cancelAnimationFrame(frame)
        document.removeEventListener('scroll', schedule, true)
        window.removeEventListener('resize', schedule)
        document.removeEventListener('keydown', cancelOnEscape)
        drag.current = null
        if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
        if (mode === 'dispose') return
        // Commit the final pointer sample and leave the preview in one render.
        // A pending animation frame may not have reached React yet.
        if (mode === 'drop') {
          update(true)
          if (layout !== tiles) onChange(layout)
        }
        setPreview(undefined)
      },
    }
  }

  function controls(id: string, resize: boolean): React.ComponentProps<'button'> {
    return {
      disabled: saving,
      onPointerDown: (e) => start(e, id, resize),
      onPointerMove: (e) => {
        if (drag.current?.pointerId === e.pointerId) drag.current.move(e.clientX, e.clientY)
      },
      onPointerUp: (e) => {
        if (drag.current?.pointerId !== e.pointerId) return
        drag.current.move(e.clientX, e.clientY)
        drag.current.stop('drop')
      },
      onPointerCancel: (e) => {
        if (drag.current?.pointerId === e.pointerId) drag.current.stop('cancel')
      },
      onLostPointerCapture: (e) => {
        if (drag.current?.pointerId === e.pointerId) drag.current.stop('cancel')
      },
      onKeyDown: (e) => {
        const delta = arrows[e.key]
        if (!delta || drag.current) return
        e.preventDefault()
        setAnimated(true)
        onChange(changeTile(tiles, id, resize, ...delta))
      },
    }
  }

  const stacked = narrow && !editing
  const byId = React.useMemo(
    () =>
      new Map(charts.map((chart) => [chart.id, { chart, content: renderChart(chart, !stacked) }])),
    [charts, renderChart, stacked],
  )
  const layout = preview?.layout ?? tiles
  const tilesById = new Map(layout.map((tile) => [tile.id, tile]))
  // Keep the DOM order stable during pointer capture even when the snap
  // calculation returns the dragged tile first.
  const orderedTiles = editing ? charts.flatMap((chart) => tilesById.get(chart.id) ?? []) : tiles
  const destination = active ? tilesById.get(active) : undefined
  const lines = 'color-mix(in srgb, var(--primary) 22%, transparent)'
  return (
    <div ref={viewport} className={cn(editing && 'overflow-x-auto rounded-lg bg-muted/40')}>
      <div
        ref={grid}
        data-slot="dashboard-grid"
        className={cn(
          editing
            ? 'relative isolate min-w-[720px] select-none [container-type:inline-size]'
            : 'grid',
          stacked && 'gap-3',
        )}
        style={
          editing
            ? {
                minHeight: Math.max(8, ...layout.map((tile) => tile.y + tile.h + 3)) * ROW,
                backgroundSize: `${100 / DASHBOARD_GRID.columns}% ${ROW}px`,
                backgroundImage: `linear-gradient(to right, ${lines} 1px, transparent 1px), linear-gradient(to bottom, ${lines} 1px, transparent 1px)`,
              }
            : stacked
              ? undefined
              : {
                  gridTemplateColumns: `repeat(${DASHBOARD_GRID.columns}, minmax(0, 1fr))`,
                  gridAutoRows: ROW,
                }
        }
      >
        {editing && destination && (
          <div
            aria-hidden="true"
            data-slot="dashboard-drop-target"
            className={cn('pointer-events-none absolute left-0 top-0 p-1.5', tileTransition)}
            style={tileRect(destination)}
          >
            <div className="h-full rounded-lg border border-dashed border-primary/50 bg-primary/10" />
          </div>
        )}
        {orderedTiles.map((item) => {
          const { id, x, y, w, h } = item
          const entry = byId.get(id)
          if (!entry) return null
          const { chart, content } = entry
          const title = chart.title || t('chart:untitled')
          return (
            <div
              key={id}
              data-slot="dashboard-tile"
              data-dragging={active === id || undefined}
              className={cn(
                'min-w-0',
                editing ? 'absolute left-0 top-0' : 'relative',
                !stacked && 'p-1.5',
                editing &&
                  animated &&
                  (active === id ? 'will-change-transform transition-none' : tileTransition),
                editing && raised === id && 'z-10',
              )}
              style={
                editing
                  ? preview?.id === id
                    ? preview.initialStyle
                    : tileRect(item)
                  : stacked
                    ? undefined
                    : { gridColumn: `${x + 1} / span ${w}`, gridRow: `${y + 1} / span ${h}` }
              }
            >
              <div
                inert={editing}
                className={cn(!stacked && 'h-full', editing && 'pointer-events-none opacity-95')}
              >
                {content}
              </div>
              {editing && (
                <>
                  <button
                    type="button"
                    {...controls(id, false)}
                    aria-label={t('dashboard:moveTile', { title })}
                    className={cn(
                      'absolute inset-1.5 pointer-coarse:bottom-auto pointer-coarse:h-11 flex touch-none cursor-grab items-start justify-between rounded-lg border border-dashed border-primary/50 p-2 hover:ring-2 hover:ring-primary/50 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing',
                      active === id && 'bg-primary/5 shadow-lg ring-2 ring-primary',
                    )}
                  >
                    <GripVertical className="size-5 text-muted-foreground" />
                    <span className="rounded bg-muted px-2 py-1 text-xs tabular-nums">
                      {w} × {h}
                    </span>
                  </button>
                  <Button
                    {...controls(id, true)}
                    size="icon-sm"
                    variant="outline-primary"
                    className="absolute right-1.5 bottom-1.5 touch-none cursor-nwse-resize"
                    aria-label={t('dashboard:resizeTile', { title })}
                  >
                    <MoveDiagonal2 />
                  </Button>
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
