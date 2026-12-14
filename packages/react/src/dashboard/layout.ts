import { DASHBOARD_GRID, type ChartDef, type ChartLayout } from '@modern-admin/core'

export interface Tile extends ChartLayout {
  id: string
}

export function readingOrder(a: Tile, b: Tile): number {
  return a.y - b.y || a.x - b.x
}

function overlaps(a: Tile, b: Tile): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

// Only move intersecting cards. Empty space deliberately left by the user
// must survive subsequent edits, reloads and the removal of other cards.
function placeBelow(tile: Tile, placed: Tile[]): Tile {
  let next = tile
  for (const other of [...placed].sort(readingOrder)) {
    if (overlaps(next, other)) next = { ...next, y: other.y + other.h }
  }
  return next
}

/** Charts arrive in legacy order. Reserve saved positions first, then flow
 * unplaced cards in rows so half/full layouts also work without migration. */
export function dashboardLayout(charts: ChartDef[]): Tile[] {
  const tiles: Tile[] = []
  for (const chart of charts) {
    if (chart.layout) tiles.push(placeBelow({ ...chart.layout, id: chart.id }, tiles))
  }
  let x = 0
  let y = 0
  for (const chart of charts) {
    if (chart.layout) continue
    const w = chart.width === 'full' ? DASHBOARD_GRID.columns : DASHBOARD_GRID.columns / 2
    const uptime =
      chart.visualisation === 'statusHistory' || chart.visualisation === 'stateTimeline'
    const h = uptime
      ? chart.groupBy
        ? 6
        : 4
      : ['kpi', 'stat', 'gauge'].includes(chart.visualisation)
        ? 5
        : 8
    if (x + w > DASHBOARD_GRID.columns) {
      y = Math.max(...tiles.filter((t) => t.y === y).map((t) => t.y + t.h), y)
      x = 0
    }
    const tile = placeBelow({ id: chart.id, x, y, w, h }, tiles)
    tiles.push(tile)
    x += w
    y = tile.y
  }
  return tiles.sort(readingOrder)
}

export function changeTile(
  tiles: Tile[],
  id: string,
  resize: boolean,
  dx: number,
  dy: number,
): Tile[] {
  const start = tiles.find((tile) => tile.id === id)!
  const active = resize
    ? {
        ...start,
        w: Math.max(
          DASHBOARD_GRID.minWidth,
          Math.min(DASHBOARD_GRID.columns - start.x, start.w + dx),
        ),
        h: Math.max(DASHBOARD_GRID.minHeight, Math.min(DASHBOARD_GRID.maxHeight, start.h + dy)),
      }
    : {
        ...start,
        x: Math.max(0, Math.min(DASHBOARD_GRID.columns - start.w, start.x + dx)),
        y: Math.max(0, Math.min(DASHBOARD_GRID.maxY, start.y + dy)),
      }
  const rest = tiles.filter((tile) => tile.id !== id).sort(readingOrder)
  const placed = [active]
  for (const tile of rest) {
    // When dragging one card onto another, use the vacated slot if it fits.
    if (!resize && overlaps(tile, active)) {
      const swapped = { ...tile, x: start.x, y: start.y }
      if (
        swapped.w <= start.w &&
        swapped.h <= start.h &&
        !placed.some((t) => overlaps(t, swapped))
      ) {
        placed.push(swapped)
        continue
      }
    }
    placed.push(placeBelow(tile, placed))
  }
  return placed.some((tile) => tile.y > DASHBOARD_GRID.maxY) ? tiles : placed
}
