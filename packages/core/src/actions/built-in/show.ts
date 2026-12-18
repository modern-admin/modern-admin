import { RecordNotFoundError } from '../../errors'
import { recordTag, recordsTag } from '../cache-runtime.js'
import { actionCacheKey, recordCacheKey } from '../cache-keys.js'
import { resolveResourceCacheConfig } from '../../decorators/cache-config.js'
import type { Action, ActionContext, ActionRequest, RecordActionResponse } from '../action.js'

const handler = async (
  request: ActionRequest,
  context: ActionContext,
): Promise<RecordActionResponse> => {
  const { resource, cacheRuntime, admin } = context
  const id = request.params.recordId
  if (!id) throw new Error('show action requires recordId')

  const resourceId = context.tenant ? resource.decorate().id : resource.id()
  const cacheKey = recordCacheKey(resourceId, id)
  const cfg = resolveResourceCacheConfig(resource.decorate().options, 'show')

  return cacheRuntime.read<RecordActionResponse>(
    actionCacheKey(context, cacheKey),
    {
      enabled: cfg.enabled,
      ttl: cfg.ttl,
      jitterRatio: cfg.jitterRatio,
      crossReplicaLock: cfg.crossReplicaLock,
      // Show responses are scoped to a single record — mutating any
      // other record of the same resource does NOT invalidate this
      // entry (the `list:<resourceId>` tag is enough for list-side
      // invalidation). The resource-wide `records:` tag exists for
      // cross-resource invalidation: when a referenced/related resource
      // changes, the affected parent record ids are unknown, so all
      // record entries of the resource drop together.
      tags: admin.actionCacheTags(context, [recordTag(resourceId, id), recordsTag(resourceId)]),
      refresh: request.refresh === true,
      onChanged: () => admin.invalidateResourceCaches(resourceId, [], undefined, context.tenant),
    },
    async () => {
      const record = await resource.findOne(id)
      if (!record) throw new RecordNotFoundError(id, resource.id())
      return { record: record.toJSON() }
    },
  )
}

export const showAction: Action<RecordActionResponse> = {
  name: 'show',
  actionType: 'record',
  isAccessible: true,
  isVisible: true,
  component: 'Show',
  handler,
}
