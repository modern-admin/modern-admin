import * as React from 'react'
import { GripVertical, MoveDiagonal2 } from 'lucide-react'
import { DASHBOARD_GRID, type ChartDef } from '@modern-admin/core'
import { Button, cn } from '@modern-admin/ui'
import { changeTile, type Tile } from '../dashboard/layout.js'
import { useI18n } from '../i18n.js'

const ROW = 56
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
  const [active, setActive] = React.useState<string>()
  const drag = React.useRef<{
    pointerId: number
    move(x: number, y: number): void
    stop(cancel: boolean): void
  } | null>(null)

  React.useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setNarrow(entry!.contentRect.width < 720))
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])
  React.useEffect(() => () => drag.current?.stop(false), [editing])

  function start(event: React.PointerEvent<HTMLButtonElement>, id: string, resize: boolean): void {
    if (event.button !== 0 || drag.current) return
    const canvas = grid.current!
    const scroller = viewport.current!
    const main = canvas.closest('main') ?? document.documentElement
    const origin = canvas.getBoundingClientRect()
    const offsetX = event.clientX - origin.left
    const offsetY = event.clientY - origin.top
    let x = event.clientX
    let y = event.clientY
    let lastX = 0
    let lastY = 0
    let frame: number
    function preview(): void {
      const bounds = canvas.getBoundingClientRect()
      const dx = Math.round(((x - bounds.left - offsetX) * DASHBOARD_GRID.columns) / bounds.width)
      const dy = Math.round((y - bounds.top - offsetY) / ROW)
      if (dx === lastX && dy === lastY) return
      lastX = dx
      lastY = dy
      // Always start from the pointer-down snapshot. Moving back restores
      // every displaced neighbor, regardless of the path taken.
      onChange(changeTile(tiles, id, resize, dx, dy))
    }
    function scroll(): void {
      const { left, right } = scroller.getBoundingClientRect()
      const { top, bottom } = main.getBoundingClientRect()
      const dx = x < left + 24 ? -10 : x > right - 24 ? 10 : 0
      const dy =
        y < Math.max(top, 0) + 32 ? -10 : y > Math.min(bottom, window.innerHeight) - 32 ? 10 : 0
      if (dx) scroller.scrollLeft += dx
      if (dy) main.scrollTop += dy
      if (dx || dy) preview()
      frame = requestAnimationFrame(scroll)
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    setActive(id)
    frame = requestAnimationFrame(scroll)
    drag.current = {
      pointerId: event.pointerId,
      move(nextX, nextY) {
        x = nextX
        y = nextY
        preview()
      },
      stop(cancel) {
        cancelAnimationFrame(frame)
        drag.current = null
        setActive(undefined)
        if (cancel) onChange(tiles)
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
        drag.current.stop(false)
      },
      onPointerCancel: (e) => {
        if (drag.current?.pointerId === e.pointerId) drag.current.stop(true)
      },
      onLostPointerCapture: (e) => {
        if (drag.current?.pointerId === e.pointerId) drag.current.stop(true)
      },
      onKeyDown: (e) => {
        if (e.key === 'Escape') drag.current?.stop(true)
        const delta = arrows[e.key]
        if (!delta || drag.current) return
        e.preventDefault()
        onChange(changeTile(tiles, id, resize, ...delta))
      },
    }
  }

  const stacked = narrow && !editing
  const byId = new Map(charts.map((c) => [c.id, c]))
  const lines = 'color-mix(in srgb, var(--primary) 22%, transparent)'
  return (
    <div ref={viewport} className={cn(editing && 'overflow-x-auto rounded-lg bg-muted/40')}>
      <div
        ref={grid}
        data-slot="dashboard-grid"
        className={cn('grid', stacked && 'gap-3', editing && 'min-w-[720px] select-none')}
        style={
          stacked
            ? undefined
            : {
                gridTemplateColumns: `repeat(${DASHBOARD_GRID.columns}, minmax(0, 1fr))`,
                gridAutoRows: ROW,
                ...(editing && {
                  minHeight: Math.max(8, ...tiles.map((tile) => tile.y + tile.h + 3)) * ROW,
                  alignContent: 'start',
                  backgroundSize: `${100 / DASHBOARD_GRID.columns}% ${ROW}px`,
                  backgroundImage: `linear-gradient(to right, ${lines} 1px, transparent 1px), linear-gradient(to bottom, ${lines} 1px, transparent 1px)`,
                }),
              }
        }
      >
        {tiles.map(({ id, x, y, w, h }) => {
          const chart = byId.get(id)
          if (!chart) return null
          const title = chart.title || t('chart:untitled')
          return (
            <div
              key={id}
              data-slot="dashboard-tile"
              className={cn('relative min-w-0', !stacked && 'p-1.5')}
              style={
                stacked
                  ? undefined
                  : { gridColumn: `${x + 1} / span ${w}`, gridRow: `${y + 1} / span ${h}` }
              }
            >
              <div
                inert={editing}
                className={cn(!stacked && 'h-full', editing && 'pointer-events-none opacity-95')}
              >
                {renderChart(chart, !stacked)}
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
