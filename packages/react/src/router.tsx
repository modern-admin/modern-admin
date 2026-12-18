import type { ResourcePresentation } from '@modern-admin/core'
// Routing engine compat layer over @tanstack/react-router with `createBrowserHistory()`.
//
// Why browser history? Clean, standard path-based URLs (`/resources/:id?page=2`).
// Works with server-side analytics and deep links. Requires an SPA fallback rule
// on the server (`try_files ... index.html` in nginx, `historyApiFallback` in
// Vite preview). This is the one-line standard config for any modern static host
// (Vercel, Netlify, nginx). No SSR is used — admin pages are auth-walled.
//
// Why TSR? Future-proof primitives — devtools, search-param schemas, per-route
// loaders, code-splitting — without paying for SSR/Nitro (TanStack Start).
//
// Public API (Route discriminated union, `Link`, `useRoute`, `useNavigate`,
// `buildHref`) is kept stable. `Route` is the canonical surface; the underlying
// TSR state is mapped to it via `parseLocation`. Search params are kept
// opaque to TSR (`parseSearch`/`stringifySearch` are no-ops in `admin-router`):
// `ListQueryState` (with `filters[<key>]=<v>` keys) is parsed manually from
// the raw `searchStr` so the URL format doesn't depend on TSR's JSON-search encoding.

import * as React from 'react'
import { useRouter, useRouterState } from '@tanstack/react-router'
import type { FilterMap } from '@modern-admin/core'
import { appendFilterQuery, parseFilterQuery } from './filter-query.js'

/**
 * Provides the SPA mount basepath (e.g. `/admin`) to all navigation
 * primitives (`Link`, `useNavigate`, `useRoute`). Set by
 * `AdminRouterProvider` from `window.__MODERN_ADMIN__.basePath`. Defaults
 * to `''` (root mount).
 */
export const BasepathContext = React.createContext<string>('')

/** Returns the normalised basepath (never has a trailing slash; `''` at root). */
export const useBasepath = (): string => React.useContext(BasepathContext)

/** URL-persisted state for the resource list page. */
export interface ListQueryState {
  page?: number
  perPage?: number
  sortBy?: string
  direction?: 'asc' | 'desc'
  presentation?: ResourcePresentation
  /** Calendar month in YYYY-MM. */
  month?: string
  /** Per-column filter values keyed by property path. */
  filters?: FilterMap
}

/** Independent related tables, keyed by `resourceId::foreignKey`. */
export interface ShowQueryState {
  relatedTab?: string
  related?: Record<string, ListQueryState>
}

export type ActivityTab = 'notifications' | 'jobs' | 'alerts'

export type Route =
  | { name: 'home'; groupId?: string }
  | { name: 'audit-log' }
  | { name: 'cache' }
  | { name: 'activity'; tab?: ActivityTab; jobId?: string }
  | { name: 'list'; resourceId: string; query?: ListQueryState; viewId?: string }
  | { name: 'show'; resourceId: string; recordId: string; query?: ShowQueryState }
  | { name: 'edit'; resourceId: string; recordId: string }
  | { name: 'new'; resourceId: string }
  /**
   * Custom-action page — the surface for actions declaring a `component`.
   * Resource-scoped by default, record-scoped when `recordId` is set, and
   * bulk-scoped when `recordIds` carries a selection (serialized as a
   * `?recordIds=a,b,c` query param so the page survives a refresh).
   * Mirrors AdminJS's `/resources/:id/actions/:name` URLs.
   */
  | {
      name: 'action'
      resourceId: string
      actionName: string
      recordId?: string
      recordIds?: string[]
    }
  /** Settings hub. Sub-section selected via `section` (e.g. 'api-keys'). */
  | { name: 'settings'; section?: string }
  /**
   * Extension page registered by a Pro plugin via `registerExtensionRoute`.
   * Renders at `/ext/<key>` inside the authenticated admin shell.
   */
  | { name: 'extension'; key: string }

const parseListQuery = (search: string): ListQueryState | undefined => {
  if (!search) return undefined
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const out: ListQueryState = {}
  const page = params.get('page')
  if (page) {
    const n = Number(page)
    if (Number.isFinite(n) && n >= 1) out.page = n
  }
  const perPage = params.get('perPage')
  if (perPage) {
    const n = Number(perPage)
    if (Number.isFinite(n) && n >= 1) out.perPage = n
  }
  const sortBy = params.get('sortBy')
  if (sortBy) out.sortBy = sortBy
  const presentation = params.get('presentation')
  if (presentation === 'table' || presentation === 'kanban' || presentation === 'calendar') {
    out.presentation = presentation
  }
  const month = params.get('month')
  if (month && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month)) out.month = month
  const direction = params.get('direction')
  if (direction === 'asc' || direction === 'desc') out.direction = direction
  const filters = parseFilterQuery(params)
  if (filters) out.filters = filters
  return Object.keys(out).length > 0 ? out : undefined
}

const buildListQuery = (q: ListQueryState | undefined, defaultPerPage = 20): string => {
  if (!q) return ''
  const params = new URLSearchParams()
  if (q.page != null && q.page !== 1) params.set('page', String(q.page))
  if (q.perPage != null && q.perPage !== defaultPerPage) params.set('perPage', String(q.perPage))
  if (q.sortBy) params.set('sortBy', q.sortBy)
  if (q.direction) params.set('direction', q.direction)
  if (q.presentation) params.set('presentation', q.presentation)
  if (q.month) params.set('month', q.month)
  if (q.filters) appendFilterQuery(params, q.filters)
  const s = params.toString()
  return s ? `?${s}` : ''
}

const parseShowQuery = (search: string): ShowQueryState | undefined => {
  const params = new URLSearchParams(search)
  const out: ShowQueryState = {}
  const relatedTab = params.get('relatedTab')
  if (relatedTab) out.relatedTab = relatedTab
  const tables = new Map<string, URLSearchParams>()
  params.forEach((value, key) => {
    const match = /^related\[([^\]]+)]\[([^\]]+)](.*)$/.exec(key)
    if (!match) return
    const tableKey = match[1]!
    const table = tables.get(tableKey) ?? new URLSearchParams()
    table.append(match[2]! + match[3]!, value)
    tables.set(tableKey, table)
  })
  const related = new Map<string, ListQueryState>()
  for (const [key, params] of tables) {
    const query = parseListQuery(params.toString())
    if (query) related.set(key, query)
  }
  if (related.size) out.related = Object.fromEntries(related)
  return Object.keys(out).length ? out : undefined
}

const buildShowQuery = (q: ShowQueryState | undefined): string => {
  if (!q) return ''
  const params = new URLSearchParams()
  if (q.relatedTab) params.set('relatedTab', q.relatedTab)
  for (const [key, query] of Object.entries(q.related ?? {})) {
    // Related tables default to 10 rows; preserve an explicit size of 20.
    new URLSearchParams(buildListQuery(query, 10)).forEach((value, name) => {
      params.append(`related[${key}]${name.replace(/^([^[]+)/, '[$1]')}`, value)
    })
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

/** Read a bulk action's selection back out of `?recordIds=a,b,c`. Returns
 *  `undefined` (rather than an empty array) when absent, so the route object
 *  stays free of a meaningless `recordIds: []`. */
const parseRecordIds = (search: string): string[] | undefined => {
  if (!search) return undefined
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const raw = params.get('recordIds')
  if (!raw) return undefined
  const ids = raw.split(',').filter(Boolean)
  return ids.length > 0 ? ids : undefined
}

/** Map a TSR location (pathname + raw searchStr) to the canonical `Route`
 *  union the rest of the codebase consumes. Pure — used both at render
 *  time (via `useRoute`) and outside the React tree if ever needed. */
export const parseLocation = (pathname: string, searchStr: string): Route => {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0) {
    const groupId = new URLSearchParams(searchStr).get('group')
    return groupId ? { name: 'home', groupId } : { name: 'home' }
  }
  if (parts[0] === 'audit-log') return { name: 'audit-log' }
  if (parts[0] === 'cache') return { name: 'cache' }
  if (parts[0] === 'activity') {
    const params = new URLSearchParams(searchStr)
    const tab = params.get('tab')
    const jobId = params.get('job')
    return {
      name: 'activity',
      ...(tab === 'jobs' || tab === 'alerts' ? { tab } : {}),
      ...(tab === 'jobs' && jobId ? { jobId } : {}),
    }
  }
  if (parts[0] === 'settings') {
    const section = parts[1] ? decodeURIComponent(parts[1]) : undefined
    return section ? { name: 'settings', section } : { name: 'settings' }
  }
  if (parts[0] === 'ext' && parts[1]) {
    return { name: 'extension', key: decodeURIComponent(parts[1]) }
  }
  if (parts[0] === 'resources' && parts[1]) {
    const resourceId = decodeURIComponent(parts[1])
    if (parts[2] === 'new') return { name: 'new', resourceId }
    // Action segments are checked before the record patterns below, so a
    // record whose id is literally `actions` would be shadowed — the same
    // trade-off `new` already makes.
    if (parts[2] === 'actions' && parts[3]) {
      const recordIds = parseRecordIds(searchStr)
      return {
        name: 'action',
        resourceId,
        actionName: decodeURIComponent(parts[3]),
        ...(recordIds ? { recordIds } : {}),
      }
    }
    if (parts[2] && parts[3] === 'actions' && parts[4]) {
      return {
        name: 'action',
        resourceId,
        recordId: decodeURIComponent(parts[2]),
        actionName: decodeURIComponent(parts[4]),
      }
    }
    if (parts[2] && parts[3] === 'edit') {
      return { name: 'edit', resourceId, recordId: decodeURIComponent(parts[2]) }
    }
    if (parts[2]) {
      const query = parseShowQuery(searchStr)
      return {
        name: 'show',
        resourceId,
        recordId: decodeURIComponent(parts[2]),
        ...(query ? { query } : {}),
      }
    }
    const query = parseListQuery(searchStr)
    const params = new URLSearchParams(searchStr)
    const viewId = params.get('view')
    if (viewId) {
      return {
        name: 'list',
        resourceId,
        viewId,
        ...(params.has('draft') ? { query: query ?? {} } : {}),
      }
    }
    return query ? { name: 'list', resourceId, query } : { name: 'list', resourceId }
  }
  return { name: 'home' }
}

/** Build a path URL for the given route. Pure — kept for tests and for
 *  `<Link>` href generation. */
export const buildHref = (route: Route): string => {
  switch (route.name) {
    case 'home':
      return route.groupId ? `/?${new URLSearchParams({ group: route.groupId })}` : '/'
    case 'audit-log':
      return '/audit-log'
    case 'cache':
      return '/cache'
    case 'activity': {
      const params = new URLSearchParams()
      if (route.tab && route.tab !== 'notifications') params.set('tab', route.tab)
      if (route.tab === 'jobs' && route.jobId) params.set('job', route.jobId)
      return params.size ? `/activity?${params}` : '/activity'
    }
    case 'list': {
      const base = `/resources/${encodeURIComponent(route.resourceId)}`
      const search = buildListQuery(route.query)
      if (!route.viewId) return base + search
      const params = new URLSearchParams(search)
      params.set('view', route.viewId)
      if (route.query) params.set('draft', '1')
      return `${base}?${params}`
    }
    case 'show':
      return `/resources/${encodeURIComponent(route.resourceId)}/${encodeURIComponent(route.recordId)}${buildShowQuery(route.query)}`
    case 'edit':
      return `/resources/${encodeURIComponent(route.resourceId)}/${encodeURIComponent(route.recordId)}/edit`
    case 'new':
      return `/resources/${encodeURIComponent(route.resourceId)}/new`
    case 'action': {
      const base = `/resources/${encodeURIComponent(route.resourceId)}`
      const scope = route.recordId ? `${base}/${encodeURIComponent(route.recordId)}` : base
      const path = `${scope}/actions/${encodeURIComponent(route.actionName)}`
      if (!route.recordIds?.length) return path
      const params = new URLSearchParams({ recordIds: route.recordIds.join(',') })
      return `${path}?${params.toString()}`
    }
    case 'settings':
      return route.section ? `/settings/${encodeURIComponent(route.section)}` : '/settings'
    case 'extension':
      return `/ext/${encodeURIComponent(route.key)}`
  }
}

/** Current canonical route, derived from the live TSR state.
 *  When the router has a basepath, TSR strips it from `location.pathname`
 *  before exposing it in state — so `parseLocation` sees only the
 *  basepath-relative portion. */
export const useRoute = (): Route =>
  useRouterState({
    select: (s) => parseLocation(s.location.pathname, s.location.searchStr ?? ''),
  })

/** Imperative navigator. Same signature as the legacy custom router so
 *  call-sites don't change. Goes through TSR history → re-routing flows
 *  through TSR's lifecycle. */
export const useNavigate = (): ((route: Route) => void) => {
  const router = useRouter()
  const basepath = useBasepath()
  return React.useCallback(
    (next: Route) => {
      router.history.push(basepath + buildHref(next))
    },
    [router, basepath],
  )
}

/** Open an in-app route in a new browser tab, honouring the admin's
 *  `basepath`. `buildHref` returns a basepath-relative path, so we prepend
 *  the basepath the same way `Link`/`useNavigate` do — otherwise the new tab
 *  loads a URL outside the admin mount (e.g. `/resources/...` instead of
 *  `/admin/resources/...`). */
export const useOpenInNewTab = (): ((route: Route) => void) => {
  const basepath = useBasepath()
  return React.useCallback(
    (route: Route) => {
      if (typeof window === 'undefined') return
      window.open(basepath + buildHref(route), '_blank', 'noopener,noreferrer')
    },
    [basepath],
  )
}

export interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  to: Route
}

/** Anchor with path href + client-side navigation on plain left-click.
 *  Modifier clicks (cmd/ctrl/shift/alt, middle button) fall through to
 *  default browser behaviour so "open in new tab" keeps working. */
export const Link = ({ to, onClick, ...rest }: LinkProps): React.ReactElement => {
  const router = useRouter()
  const basepath = useBasepath()
  const href = basepath + buildHref(to)
  const handleClick = React.useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event)
      if (event.defaultPrevented) return
      if (event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (rest.target && rest.target !== '_self') return
      event.preventDefault()
      router.history.push(href)
    },
    [onClick, router, href, rest.target],
  )
  return <a href={href} onClick={handleClick} {...rest} />
}
