import { RecordConflictError } from '../../errors/record-conflict.js'
import { BulkEditConflictError } from '../../bulk-edit.js'
import { RecordNotFoundError } from '../../errors'
import type { Action, ActionContext, ActionRequest, RecordActionResponse } from '../action.js'

const handler = async (
  request: ActionRequest,
  context: ActionContext,
): Promise<RecordActionResponse> => {
  const { resource } = context
  const id = request.params.recordId
  if (!id) throw new Error('edit action requires recordId')

  if (request.method === 'get') {
    const record = await resource.findOne(id)
    if (!record) throw new RecordNotFoundError(id, resource.id())
    return { record: record.toJSON() }
  }

  const payload = (request.payload ?? {}) as Record<string, unknown>
  const expected = context.expectedValues
  const updated = expected
    ? await resource.updateIf?.(id, payload, expected)
    : await resource.update(id, payload)
  if (!updated) {
    if (request.expectedValues) throw new BulkEditConflictError()
    if (expected) throw new RecordConflictError()
    throw new RecordNotFoundError(id, resource.id())
  }
  // Cache invalidation happens centrally in `ModernAdmin.invoke()` after
  // all after-hooks have run — see `invalidateMutationCaches`.
  return {
    record: resource.build(updated).toJSON(),
    notice: { message: 'Record updated', type: 'success' },
  }
}

export const editAction: Action<RecordActionResponse> = {
  name: 'edit',
  actionType: 'record',
  isAccessible: true,
  isVisible: true,
  component: 'Edit',
  handler,
}
