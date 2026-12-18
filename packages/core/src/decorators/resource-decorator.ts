import { trashAction, restoreAction } from '../actions/built-in/recycle-bin.js'
import { analyticsOptionsZ } from '../analytics/rollup.js'
import { BaseProperty, type BaseResource } from '../adapters'
import type { PropertyType } from '../adapters/types.js'
import {
  BUILT_IN_ACTIONS,
  type Action,
  type ActionContext,
  type ActionResponse,
  type Before,
} from '../actions'
import { ActionDecorator } from './action-decorator.js'
import { PropertyDecorator, type PropertyJSON } from './property-decorator.js'
import type { ResourceViews } from '../resource-views.js'
import type { PropertyContextBase } from './property-options.js'
import type { RelatedResource, ResourceOptions } from './resource-options.js'
import { canAccessRelationPath, resolveRelationPath } from '../filter/relation-path.js'

const humanize = (value: string): string =>
  value.replace(/[._-]/g, ' ').replace(/^./, (c) => c.toUpperCase())

const DEFAULT_NAVIGATION_ICON = 'Database'

type Navigation = NonNullable<Exclude<ResourceOptions['navigation'], null>>

type View = 'list' | 'show' | 'new' | 'edit' | 'filter'
const VIEWS: readonly View[] = ['list', 'show', 'new', 'edit', 'filter']

export interface ResourceJSON {
  id: string
  name: string
  navigation: ResourceOptions['navigation']
  relatedResources: ReadonlyArray<RelatedResource>
  showRelatedResources: boolean
  recycleBin?: true
  views?: ResourceViews
  properties: PropertyJSON[]
  /**
   * Per-view ordered list of property paths, computed by
   * {@link ResourceDecorator.propertiesForView}. This is the single source of
   * truth for *which* columns/fields a view shows and *in what order* —
   * honouring `listProperties`/`showProperties`/… (explicit whitelist + order)
   * and `position` (sort key), neither of which the flat `properties` array
   * encodes. The SPA resolves these paths against `properties`; anything not
   * listed (e.g. hidden by visibility, or stripped by per-record access) is
   * simply absent from the array.
   */
  propertyOrder: Record<View, string[]>
  actions: ReturnType<ActionDecorator['toDescriptor']>[]
}

const normalizeNavigation = (
  navigation: ResourceOptions['navigation'] | undefined,
): ResourceOptions['navigation'] => {
  if (navigation === undefined || navigation === null) return navigation ?? null
  return {
    ...navigation,
    icon: navigation.icon ?? DEFAULT_NAVIGATION_ICON,
  } as Navigation
}

/**
 * Wraps a BaseResource with merged options + per-property/action decorators.
 * Transports query the decorator to render UIs and route requests.
 */
export class ResourceDecorator {
  /** @internal Bound after registration so paths can cross resource boundaries. */
  resourceLookup?: (id: string) => BaseResource
  public readonly id: string
  public readonly name: string
  public readonly properties: PropertyDecorator[]
  public readonly actions: Map<string, ActionDecorator<ActionResponse>>
  public readonly navigation: ResourceOptions['navigation']
  public readonly relatedResources: ReadonlyArray<RelatedResource>
  public readonly showRelatedResources: boolean

  constructor(
    public readonly resource: BaseResource,
    public readonly options: ResourceOptions = {},
    private readonly tenancyEnabled = false,
  ) {
    if (options.analytics) analyticsOptionsZ.parse(options.analytics)
    this.id = options.id ?? resource.id()
    this.name = options.name ?? humanize(this.id)
    this.navigation = normalizeNavigation(options.navigation)
    this.relatedResources = options.relatedResources ?? []
    this.showRelatedResources = options.showRelatedResources ?? true
    for (const [mode, config] of [
      ['version', options.optimisticLock],
      ['archive', options.recycleBin],
    ] as const) {
      if (
        config &&
        (!resource.supportsRecordLifecycle(config.field, mode) ||
          (options.tenancy?.mode === 'tenant' && config.field === options.tenancy.field) ||
          (mode === 'version' && !resource.updateIf) ||
          (mode === 'archive' && !resource.restore))
      ) {
        throw new Error(`Resource ${this.id} does not support ${mode} field ${config.field}`)
      }
    }
    if (options.optimisticLock && options.actions?.edit?.handler) {
      throw new Error(
        `Resource ${this.id} must use the built-in edit handler with optimistic locking`,
      )
    }
    this.properties = this.buildPropertyDecorators(resource.properties())
    this.actions = this.buildActionDecorators(options.actions ?? {})
  }

  private buildPropertyDecorators(properties: BaseProperty[]): PropertyDecorator[] {
    const overrides = this.options.properties ?? {}
    const policy = this.tenancyEnabled ? this.options.tenancy : undefined
    const fromResource = properties
      .filter((property) => policy?.mode !== 'tenant' || property.path() !== policy.field)
      .filter(
        (p) =>
          p.path() !== this.options.optimisticLock?.field &&
          p.path() !== this.options.recycleBin?.field,
      )
      .map((p) => new PropertyDecorator(p, overrides[p.path()] ?? {}))
    // Promote option entries that don't match an existing resource property
    // into virtual fields. Used by features (e.g. passwords) to expose
    // form-only inputs that don't exist on the underlying table — paired
    // with a `before` hook that strips them from the payload before save.
    const knownPaths = new Set(properties.map((p) => p.path()))
    const virtual: PropertyDecorator[] = []
    for (const [path, opts] of Object.entries(overrides)) {
      if (knownPaths.has(path)) continue
      // Relational filters get their type from the terminal resource, once
      // all resources have been registered. They are never form fields.
      const head = properties.find((property) => property.path() === path.split('.')[0])
      if (
        path.includes('.') &&
        this.options.filterProperties?.includes(path) &&
        head?.isStored() &&
        (overrides[head?.path() ?? '']?.reference ?? head?.reference())
      ) {
        continue
      }
      // Give synthetic fields a trailing position so the position-based sort in
      // `propertiesForView` keeps them after the real (adapter-numbered)
      // columns, matching their append-at-end placement. A user-supplied
      // `position` override still wins via PropertyDecorator.position().
      const synthetic = new BaseProperty({
        path,
        type: (opts.type as PropertyType | undefined) ?? 'string',
        position: fromResource.length + virtual.length + 1,
        // No column backs a virtual field, so it can never be sorted on.
        // `BaseProperty` defaults `isSortable` to true, which had the list
        // page render a sortable header for e.g. the password input — and
        // the ORM 500 on the resulting `orderBy`. An explicit
        // `properties: { password: { isSortable: true } }` still wins, via
        // `PropertyDecorator.isSortable()`.
        isSortable: false,
      })
      virtual.push(new PropertyDecorator(synthetic, opts))
    }
    return [...fromResource, ...virtual]
  }

  private buildActionDecorators(
    overrides: NonNullable<ResourceOptions['actions']>,
  ): Map<string, ActionDecorator<ActionResponse>> {
    const result = new Map<string, ActionDecorator<ActionResponse>>()

    // Built-ins first; user overrides may tweak / disable.
    for (const action of Object.values(BUILT_IN_ACTIONS)) {
      const override = overrides[action.name]
      result.set(action.name, new ActionDecorator(action, override ?? {}, this.id))
    }
    if (this.options.recycleBin) {
      const list = result.get('list')!
      const before = list.merged.before
      const inheritListHook =
        (hook: Before): Before =>
        async (request, context) => {
          const scoped = await hook(
            { ...request, params: { ...request.params, action: 'list' } },
            { ...context, action: list.toDescriptor() },
          )
          return { ...scoped, params: { ...scoped.params, action: 'trash' } }
        }
      result.set(
        'trash',
        new ActionDecorator(
          trashAction as unknown as Action<ActionResponse>,
          {
            before: Array.isArray(before)
              ? before.map(inheritListHook)
              : before && inheritListHook(before),
            ...overrides.trash,
          },
          this.id,
        ),
      )
      result.set(
        'restore',
        new ActionDecorator(
          restoreAction as unknown as Action<ActionResponse>,
          overrides.restore ?? {},
          this.id,
        ),
      )
    }
    // Custom actions defined entirely in options (must include handler).
    for (const [name, candidate] of Object.entries(overrides)) {
      if (result.has(name)) continue
      const c = candidate as Partial<Action<ActionResponse>>
      if (typeof c.handler !== 'function' || !c.actionType) continue
      const action: Action<ActionResponse> = {
        name,
        actionType: c.actionType,
        handler: c.handler,
        ...(c.validate !== undefined ? { validate: c.validate } : {}),
        ...(c.before !== undefined ? { before: c.before } : {}),
        ...(c.after !== undefined ? { after: c.after } : {}),
        ...(c.isAccessible !== undefined ? { isAccessible: c.isAccessible } : {}),
        ...(c.isVisible !== undefined ? { isVisible: c.isVisible } : {}),
        ...(c.nesting !== undefined ? { nesting: c.nesting } : {}),
        ...(c.guard !== undefined ? { guard: c.guard } : {}),
        ...(c.component !== undefined ? { component: c.component } : {}),
        ...(c.custom !== undefined ? { custom: c.custom } : {}),
        ...(c.invalidates !== undefined ? { invalidates: c.invalidates } : {}),
      }
      result.set(name, new ActionDecorator(action, {}, this.id))
    }
    return result
  }

  getPropertyByKey(path: string): PropertyDecorator | null {
    const own = this.properties.find((p) => p.path() === path)
    if (own) return own
    if (
      !this.resourceLookup ||
      !path.includes('.') ||
      !this.options.filterProperties?.includes(path) ||
      !this.resource.property(path.split('.')[0]!)?.isStored() ||
      !this.properties.find((property) => property.path() === path.split('.')[0])?.reference()
    ) {
      return null
    }
    const entries = resolveRelationPath(this.resource, path, this.resourceLookup)
    const terminal = entries.at(-1)!.property
    const overrides = this.options.properties?.[path] ?? {}
    const synthetic = new BaseProperty({ path, type: terminal.property.type(), isSortable: false })
    const property = new PropertyDecorator(synthetic, {
      type: terminal.type(),
      reference: terminal.reference() ?? undefined,
      availableValues: terminal.availableValues() ?? undefined,
      isVisible: { list: false, show: false, new: false, edit: false, filter: true },
      ...overrides,
      isSortable: false,
      isAccessible: async (context) => {
        if (!(await canAccessRelationPath(entries, context))) return false
        return new PropertyDecorator(synthetic, overrides).isAccessible(context)
      },
    })
    return property
  }

  private serializableProperties(): PropertyDecorator[] {
    const existing = new Set(this.properties.map((property) => property.path()))
    const filters = (this.options.filterProperties ?? [])
      .filter((path) => !existing.has(path))
      .map((path) => this.getPropertyByKey(path))
      .filter((property): property is PropertyDecorator => property !== null)
    return [...this.properties, ...filters]
  }

  getAction(name: string): ActionDecorator<ActionResponse> | null {
    return this.actions.get(name) ?? null
  }

  resourceActions(): ActionDecorator<ActionResponse>[] {
    return Array.from(this.actions.values()).filter((a) => a.actionType() === 'resource')
  }

  recordActions(): ActionDecorator<ActionResponse>[] {
    return Array.from(this.actions.values()).filter((a) => a.actionType() === 'record')
  }

  bulkActions(): ActionDecorator<ActionResponse>[] {
    return Array.from(this.actions.values()).filter((a) => a.actionType() === 'bulk')
  }

  /**
   * Ordered, view-visible properties. When the matching option
   * (`listProperties`/`showProperties`/`newProperties`/`editProperties`/
   * `filterProperties`) is
   * set it acts as an explicit whitelist + order (AdminJS semantics); otherwise
   * the view-visible properties are sorted by `position()`. Serialised into
   * `ResourceJSON.propertyOrder` and consumed by the SPA — do not inline this
   * logic elsewhere.
   */
  propertiesForView(view: View): PropertyDecorator[] {
    const explicit =
      view === 'list'
        ? this.options.listProperties
        : view === 'show'
          ? this.options.showProperties
          : view === 'new'
            ? (this.options.newProperties ?? this.options.editProperties)
            : view === 'edit'
              ? this.options.editProperties
              : this.options.filterProperties
    if (explicit && explicit.length > 0) {
      return explicit
        .map((path) => this.getPropertyByKey(path))
        .filter((p): p is PropertyDecorator => p !== null)
    }
    return this.properties
      .filter((p) => p.isVisibleIn(view))
      .sort((a, b) => a.position() - b.position())
  }

  /**
   * Ordered visible property paths per view — the wire form of the config.
   * When serialising for a principal, `allowedPaths` prevents an inaccessible
   * property's name leaking through this secondary index after its descriptor
   * has already been removed from `properties`.
   */
  private buildPropertyOrder(allowedPaths?: ReadonlySet<string>): Record<View, string[]> {
    return VIEWS.reduce(
      (acc, view) => {
        acc[view] = this.propertiesForView(view)
          .map((p) => p.path())
          .filter((path) => allowedPaths?.has(path) ?? true)
        return acc
      },
      {} as Record<View, string[]>,
    )
  }

  /** Alternate layouts can only reference stored scalar fields the viewer can read. */
  viewsFor(allowed?: ReadonlySet<string>): ResourceViews | undefined {
    const { kanban, calendar } = this.options.views ?? {}
    const stored = (path: string) => {
      const field = this.resource.property(path)
      return field?.isStored() && !field.isArray() && (allowed?.has(path) ?? true) ? field : null
    }
    const result: ResourceViews = {}
    if (kanban && stored(kanban.groupBy)) {
      const columns =
        kanban.columns ??
        this.getPropertyByKey(kanban.groupBy)
          ?.availableValues()
          ?.map(({ value }) => ({ value }))
      const { cardTitle, cardSubtitle, ...settings } = kanban
      if (columns?.length && columns.length <= 16) {
        result.kanban = {
          ...settings,
          columns,
          ...(cardTitle && stored(cardTitle) ? { cardTitle } : {}),
          ...(cardSubtitle && stored(cardSubtitle) ? { cardSubtitle } : {}),
        }
      }
    }
    if (calendar) {
      const type = stored(calendar.dateProperty)?.type()
      if (type === 'date' || type === 'datetime') result.calendar = calendar
    }
    return result.kanban || result.calendar ? result : undefined
  }

  toJSON(): ResourceJSON
  toJSON(context: PropertyContextBase): Promise<ResourceJSON>
  toJSON(context?: PropertyContextBase): ResourceJSON | Promise<ResourceJSON> {
    if (context) {
      return (async () => {
        const properties = (
          await Promise.all(this.serializableProperties().map((p) => p.toJSON(context)))
        ).filter((p): p is PropertyJSON => p !== null)
        // Filter out actions the current admin cannot access, so the SPA can
        // gate UI on capability — e.g. <ReferenceLink> renders a plain badge
        // instead of a clickable show link when `show` is missing from the
        // referenced resource. Resource-level checks here use a context
        // without a `record`; per-record gating still re-runs at invoke time.
        //
        // Record-dependent predicates need the loaded record. Keep potential
        // descriptors here and defer their dynamic access/visibility checks to
        // `RecordJSON.recordActions`. Static access denials still apply.
        // Resource and bulk predicates are evaluated against this context.
        // Static visibility drops internal resource actions such as `values`
        // and `search`, both declared `isVisible: false`.
        const entries = Array.from(this.actions.values())
        const descriptors = await Promise.all(
          entries.map(async (a) => {
            const descriptor = a.toDescriptor()
            const actionContext = { ...context, action: descriptor } as ActionContext
            const deferAccess =
              descriptor.actionType === 'record' && typeof a.merged.isAccessible === 'function'
            if (!deferAccess && !(await a.isAccessible(actionContext))) return null
            if (descriptor.actionType !== 'record' && !(await a.isVisible(actionContext))) {
              return null
            }
            return descriptor
          }),
        )
        return {
          id: this.id,
          name: this.name,
          navigation: this.navigation,
          relatedResources: this.relatedResources,
          showRelatedResources: this.showRelatedResources,
          ...(this.options.recycleBin ? { recycleBin: true as const } : {}),
          properties,
          propertyOrder: this.buildPropertyOrder(new Set(properties.map((p) => p.path))),
          views: this.viewsFor(new Set(properties.map((p) => p.path))),
          actions: descriptors.filter(
            (d): d is ReturnType<ActionDecorator['toDescriptor']> => d !== null,
          ),
        }
      })()
    }
    return {
      id: this.id,
      name: this.name,
      navigation: this.navigation,
      relatedResources: this.relatedResources,
      showRelatedResources: this.showRelatedResources,
      ...(this.options.recycleBin ? { recycleBin: true as const } : {}),
      properties: this.serializableProperties().map((p) => p.toJSON()),
      propertyOrder: this.buildPropertyOrder(),
      views: this.viewsFor(),
      actions: Array.from(this.actions.values()).map((a) => a.toDescriptor()),
    }
  }
}
